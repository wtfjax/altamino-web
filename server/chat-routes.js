import { Buffer } from 'buffer';
import { scope, identifier } from './protocol.js';
import { ServiceError } from './http-client.js';
import { openChatLink } from './chat-links.js';
import { safeMessage, safeThread, safePresence } from './chat-model.js';

export const address = req => ({ ndcId: Number(req.query.ndcId || req.body?.ndcId || 0), threadId: identifier(req.params.id || req.body?.threadId) });

export function registerChats(app, { session, rateLimit, cosmetics, voiceUpload }) {
  app.get('/api/chats', session, async (req, res) => {
    const all = req.query.all === '1';
    const location = scope(req.query.ndcId);
    if (all && location !== '/g/s') throw new ServiceError('Selecione todas as conversas ou uma comunidade.', 400);
    const type = all ? 'recent-chats' : 'joined-me';
    const result = await req.session.client.request(`${location}/chat/thread?type=${type}&start=0&size=100`);
    if (!Array.isArray(result.threadList)) throw new ServiceError('O serviço não retornou a lista de conversas.');
    const chats = result.threadList.filter(t => t && typeof t.threadId === 'string' &&
      (!all || Number.isSafeInteger(t.ndcId) && t.ndcId >= 0));
    res.json({ chats: chats.map(safeThread) });
  });
  app.post('/api/chats/open-link', session, rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }), async (req, res) => {
    const result = await openChatLink(req.session.client, req.body?.url);
    res.json({ ...result, chat: safeThread(result.chat) });
  });
  app.get('/api/chats/:id/messages', session, async (req, res) => {
    const { ndcId, threadId } = address(req);
    const cursor = req.query.cursor;
    if (cursor && (typeof cursor !== 'string' || cursor.length > 256 || /[\x00-\x20\x7f]/.test(cursor))) throw new ServiceError('Cursor inválido.', 400);
    const result = await req.session.client.request(`${scope(ndcId)}/chat/thread/${threadId}/message?size=50&v=2${cursor ? `&pageToken=${encodeURIComponent(cursor)}` : ''}`);
    const nextPageToken = result.paging?.nextPageToken || null;
    res.json({ messages: (result.messageList || []).filter(Boolean).map(m => safeMessage(m)), hasMore: Boolean(nextPageToken), nextPageToken });
  });
  app.get('/api/cosmetics/package', session, async (req, res) => res.json(await cosmetics.get(req.query.url)));
  app.get('/api/stickers', session, async (req, res) => {
    const type = req.query.type === 'community-shared' ? 'community-shared' : 'my-active-collection';
    const result = await req.session.client.request(`${scope(req.query.ndcId)}/sticker-collection?type=${type}&includeStickers=true&start=0&size=100`);
    res.json({ collections: result.stickerCollectionList || [] });
  });
  app.get('/api/stickers/:id', session, async (req, res) => {
    const result = await req.session.client.request(`${scope(req.query.ndcId)}/sticker-collection/${identifier(req.params.id)}?includeStickers=true`);
    res.json({ collection: result.stickerCollection });
  });
  app.post('/api/chats/:id/presence', session, async (req, res) => res.json(safePresence(await req.session.client.watchThread(address(req)))));
  app.post('/api/chats/:id/read', session, async (req, res) => {
    const { ndcId, threadId } = address(req);
    const messageId = identifier(req.body?.messageId);
    const createdTime = req.body?.createdTime;
    if (typeof createdTime !== 'string' || !Number.isFinite(Date.parse(createdTime))) throw new ServiceError('Data da mensagem inválida.', 400);
    const result = await req.session.client.request(scope(ndcId) + '/chat/thread/' + threadId + '/mark-as-read',
      { method: 'POST', body: { messageId, createdTime } });
    if (!result.lastReadTime) throw new ServiceError('A leitura não foi confirmada pelo AltAmino.');
    res.json({ lastReadTime: result.lastReadTime });
  });
  app.post('/api/chats/:id/voice', session, rateLimit({ windowMs: 60000, limit: 12, legacyHeaders: false,
    message: { error: 'Aguarde antes de enviar mais mensagens de voz.' } }), async (req, res) => {
    const { ndcId, threadId } = address(req);
    const path = scope(ndcId) + '/chat/thread/' + threadId + '/message';
    const client = req.session.client;
    const reply = req.body?.replyTo ? { replyMessageId: identifier(req.body.replyTo) } : {};
    const clip = await voiceUpload(req.body?.data);
    if (req.aborted || res.destroyed || !client.profile) return;
    const body = { ...reply, type: 2, content: null, mediaType: 110, mediaUploadValue: clip,
      clientRefId: Math.floor(Date.now() / 10) % 2147483647 };
    const result = await client.request(path, { method: 'POST', body });
    const message = safeMessage(result.message || result);
    if (!message?.messageId || (message.threadId != null && message.threadId !== threadId)) {
      throw new ServiceError('Envio sem confirmação. Confira a conversa antes de enviar novamente.');
    }
    res.json({ message });
  });
  app.post('/api/chats/:id/messages', session, async (req, res) => {
    const { ndcId, threadId } = address(req);
    const { content, media, replyTo, stickerId } = req.body || {};
    if (typeof content !== 'string' || content.length > 10000 || (!content.trim() && !media && !stickerId)) {
      throw new ServiceError('A mensagem deve ter de 1 a 10.000 caracteres.', 400);
    }
    const body = { content: content.trim() || null, type: 0, clientRefId: Math.floor(Date.now() / 10) % 2147483647 };
    if (stickerId) {
      if (typeof stickerId !== 'string' || !/^(?:e\/[0-9a-fA-F]{2,128}|[a-zA-Z0-9_-]{1,160})$/.test(stickerId) || media) throw new ServiceError('Figurinha inválida.', 400);
      body.stickerId = stickerId; body.type = 3; body.content = null;
    }
    if (replyTo) body.replyMessageId = identifier(replyTo);
    if (media) {
      const url = new URL(media);
      // Uploads de mídia do serviço usam HTTP ou HTTPS; não permitir esquemas ativos.
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new ServiceError('Mídia inválida.', 400);
      body.mediaType = 100; body.mediaValue = url.href;
    }
    const result = await req.session.client.request(`${scope(ndcId)}/chat/thread/${threadId}/message`, { method: 'POST', body });
    const message = safeMessage(result.message || result);
    if (!message?.messageId || (message.threadId != null && message.threadId !== threadId)) {
      throw new ServiceError('Envio sem confirmação. Confira a conversa antes de enviar novamente.');
    }
    res.json({ message });
  });
  app.post('/api/media', session, async (req, res) => {
    const { data, contentType } = req.body || {};
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(contentType) || typeof data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) {
      throw new ServiceError('Envie uma imagem JPG, PNG, GIF ou WebP.', 400);
    }
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new ServiceError('A imagem deve ter até 8 MB.', 400);
    const result = await req.session.client.request('/g/s/media/upload', { method: 'POST', raw: bytes, contentType });
    if (!result.mediaValue) throw new ServiceError('O serviço não retornou a URL da imagem.');
    res.json({ url: result.mediaValue });
  });
}
