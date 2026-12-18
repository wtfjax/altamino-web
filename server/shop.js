import { Buffer } from 'buffer';
import { registerChatTips } from './chat-tools.js';
import { scope, identifier } from './protocol.js';
import { ServiceError } from './http-client.js';
import { person, positiveId } from './forum-model.js';
import { sections, selectedBubble, storeEntry, page, movement, walletBalance } from './shop-model.js';
import { CosmeticPackages } from './cosmetics.js';

const batch = 36;
const records = 20;
const root = '/api/shop/:ndcId/:kind';
const invalid = () => new ServiceError('Opção de loja inválida.', 400);
const changed = () => new ServiceError('O preço, o saldo ou a oferta mudou. Confira os dados antes de confirmar novamente.', 409);
const unavailable = () => new ServiceError('Este item não está disponível para sua conta nesta comunidade.', 409);
const membersOnly = () => new ServiceError('Escolha uma comunidade de que você participa.', 403);
const cannotVerify = () => new ServiceError('O AltAmino não confirmou a alteração. Atualize a coleção antes de tentar outra vez.', 502);
const unconfirmed = () => new ServiceError('Compra sem confirmação. Consulte a coleção e o extrato antes de tentar novamente.', 502);

async function balance(client) {
  return walletBalance(await client.request('/g/s/wallet'));
}
async function self(client, ndcId) {
  const uid = identifier(client.profile.uid);
  const { userProfile } = await client.request(scope(ndcId) + '/user-profile/' + uid);
  if (!userProfile || userProfile.uid !== uid || (userProfile.ndcId != null && userProfile.ndcId !== ndcId)) {
    throw new ServiceError('O AltAmino não confirmou seu perfil.');
  }
  return userProfile;
}
async function thread(client, ndcId, threadId) {
  const id = identifier(threadId);
  const { thread: chat } = await client.request(scope(ndcId) + '/chat/thread/' + id);
  if (chat?.threadId !== id || chat.status || chat.membershipStatus !== 1 ||
      (chat.ndcId != null && chat.ndcId !== ndcId)) throw new ServiceError('Entre no chat antes de escolher um balão.', 403);
  return id;
}

export function registerShop(app, { reader, session, info, read, pageOffset, rows, invalidate, previews = new CosmeticPackages() }) {
  // Each quote belongs to one in-memory login and is consumed before any asynchronous work.
  const pending = new WeakMap();
  const changing = new Set();
  const waiting = [];
  let processing = 0;

  async function artwork(item, frames) {
    if (processing >= 3) {
      if (waiting.length >= 48) throw new ServiceError('Aguarde a prévia da loja.', 429);
      await new Promise(resolve => waiting.push(resolve));
    }
    processing++;
    try {
      const { config, assets } = await previews.get(item.resourceUrl);
      const name = frames ? config.avatarFramePath : config.backgroundPath;
      if (typeof name !== 'string') return;
      const value = assets[name] || Object.entries(assets).find(([k]) => k.split('/').at(-1) === name.split('/').at(-1))?.[1];
      if (typeof value !== 'string') return;
      const header = /^data:(image\/(?:png|webp|jpeg|gif));base64,/.exec(value);
      if (header) return { mime: header[1], bytes: Buffer.from(value.slice(header[0].length), 'base64') };
    } finally {
      processing--;
      waiting.shift()?.();
    }
  }

  async function context(req, member = false) {
    if (!Object.hasOwn(sections, req.params.kind)) throw invalid();
    const section = sections[req.params.kind];
    const client = req.session?.client || reader(req);
    const ndcId = req.params.ndcId === '0' ? 0 : positiveId(req.params.ndcId);
    const space = ndcId ? await info(client, ndcId) : null;
    if (space && member && !space.joined) throw membersOnly();
    return { client, ndcId, section, base: scope(ndcId) };
  }
  async function exclusive(client, fn) {
    const key = client.profile.uid;
    if (changing.has(key)) throw new ServiceError('Aguarde o fim da ação anterior.', 409);
    changing.add(key);
    try { return await fn(); }
    finally { changing.delete(key); }
  }

  registerChatTips(app, { session, balance, exclusive, invalidate });
  app.get('/api/spaces/:ndcId/me', session, async (req, res) => {
    const client = req.session.client;
    const space = await info(client, req.params.ndcId);
    if (!space.joined) throw membersOnly();
    const data = await read(client, 'shop:me:' + space.ndcId, 25, async () => person(await self(client, space.ndcId), space));
    res.json({ person: data });
  });
  app.get('/api/wallet', session, async (req, res) => {
    res.json({ balance: await balance(req.session.client) });
  });
  app.get('/api/wallet/history', session, async (req, res) => {
    const start = pageOffset(req.query.start);
    const data = await req.session.client.request('/g/s/wallet/coin/history?start=' + start + '&size=' + records);
    const list = rows(data, 'coinHistoryList');
    res.json({ movements: list.map(movement).filter(Boolean), ...page(data, list, start, records) });
  });

  async function catalog({ client, section, ndcId, base }, start) {
    const data = await client.request(base + '/store/items?sectionGroupId=' + section.group + '&start=' + start + '&size=' + batch);
    const list = rows(data, 'storeItemList');
    const items = list.map(item => storeEntry(item, section, ndcId, start)).filter(Boolean);
    return { items, ...page(data, list, start, batch) };
  }
  function cachedCatalog(ctx, start) {
    const key = 'shop:' + ctx.ndcId + ':' + ctx.section.group + ':' + start;
    return read(ctx.client, key, 25, () => catalog(ctx, start));
  }
  app.get(root, async (req, res) => {
    const ctx = await context(req);
    res.json(await cachedCatalog(ctx, pageOffset(req.query.start)));
  });
  // Expose only the primary raster image of an item in the visible catalog.
  // Neither an arbitrary remote URL nor an archive filename is accepted from the visitor.
  app.get(root + '/art/:id', async (req, res) => {
    const id = identifier(req.params.id);
    const ctx = await context(req);
    const { items } = await cachedCatalog(ctx, pageOffset(req.query.start));
    const item = items.find(i => i.id === id);
    if (!item?.resourceUrl) throw new ServiceError('Imagem indisponível.', 404);
    const file = await artwork(item, ctx.section === sections.frames);
    if (!file?.bytes.length) throw new ServiceError('Imagem indisponível.', 404);
    res.type(file.mime).set('X-Content-Type-Options', 'nosniff').send(file.bytes);
  });

  async function collection({ client, section, ndcId, base }, start, threadId) {
    const path = base + '/' + section.path + '?start=' + start + '&size=' + batch + (threadId ? '&threadId=' + threadId : '');
    const data = await client.request(path);
    const list = rows(data, section.field + 'List');
    const items = list.map(item => storeEntry(item, section, ndcId, start, true)).filter(Boolean);
    const active = section === sections.bubbles ? selectedBubble(data.currentSelectedBubbleId) : items.find(i => i.active)?.id;
    if (section === sections.bubbles && active !== undefined) {
      for (const item of items) item.active = item.id === active;
    }
    return { items, active, ...page(data, list, start, batch) };
  }
  app.get(root + '/mine', session, async (req, res) => {
    const ctx = await context(req, true);
    const start = pageOffset(req.query.start);
    if (req.query.threadId !== undefined && ctx.section !== sections.bubbles) throw invalid();
    const id = req.query.threadId !== undefined ? await thread(ctx.client, ctx.ndcId, req.query.threadId) : undefined;
    res.json(await collection(ctx, start, id));
  });

  async function verifyOffer(ctx, id, start) {
    const item = (await catalog(ctx, start)).items.find(i => i.id === id);
    if (!item || item.price === null) throw unavailable();
    if (item.owned) throw new ServiceError('Esse item já está na sua coleção.', 409);
    let total = item.price;
    if (item.membership || item.plusPrice !== undefined) {
      const status = (await self(ctx.client, 0)).accountMembershipStatus;
      if (![0, 1].includes(status)) throw new ServiceError('Não foi possível verificar o seu plano no AltAmino.');
      if (status !== 1 && item.membership) throw new ServiceError('Este item é exclusivo para assinantes do Amino+.', 403);
      if (status === 1 && item.plusPrice !== undefined) total = item.plusPrice;
    }
    const coins = await balance(ctx.client);
    return { item, total, balance: coins };
  }
  app.post(root + '/quote', session, async (req, res) => {
    const id = identifier(req.body?.id);
    const start = req.body?.start ?? 0;
    if (!Number.isSafeInteger(start) || start < 0 || start > 10000) throw invalid();
    const ctx = await context(req, true);
    const data = await verifyOffer(ctx, id, start);
    const confirmId = globalThis.crypto.randomUUID();
    pending.set(ctx.client, { ...data, confirmId, ndcId: ctx.ndcId, kind: ctx.section.group, until: Date.now() + 120000 });
    res.json({ ...data, confirmId });
  });
  app.post(root + '/purchase', session, async (req, res) => {
    const client = req.session.client;
    const quote = pending.get(client);
    if (!quote || req.body?.confirm !== true || req.body.confirmId !== quote.confirmId || quote.until < Date.now() ||
        req.body.total !== quote.total || req.body.id !== quote.item.id ||
        String(quote.ndcId) !== req.params.ndcId || quote.kind !== sections[req.params.kind]?.group) {
      throw new ServiceError('Confirmação ausente ou vencida. Revise a compra novamente.', 409);
    }
    pending.delete(client);
    await exclusive(client, async () => {
      const ctx = await context(req, true);
      const { item, total, balance: coins } = await verifyOffer(ctx, quote.item.id, quote.item.start);
      if (quote.until < Date.now() || total !== quote.total || coins !== quote.balance ||
          ['name', 'duration', 'price', 'membership', 'plusPrice'].some(k => item[k] !== quote.item[k])) throw changed();
      if (coins < total && total > 0) throw new ServiceError('Saldo insuficiente para este item.', 409);
      if (client.closed) throw new ServiceError('Sessão encerrada.', 401);
      let result;
      try {
        result = await client.request(ctx.base + '/store/purchase', { method: 'POST', body: { objectId: item.id, objectType: ctx.section.type } });
      } catch (e) {
        if (e.status === 401) throw e;
        throw unconfirmed();
      } finally { invalidate(client); }
      const saved = storeEntry(result?.storeItem, ctx.section, ctx.ndcId);
      if (!saved?.owned || saved.id !== item.id) throw unconfirmed();
      res.json({ item: saved });
    });
  });

  app.post(root + '/apply', session, async (req, res) => {
    const frame = req.params.kind === 'frames';
    const id = req.body?.id === null ? null : identifier(req.body?.id);
    const mode = req.body?.target;
    if (req.body?.confirm !== true || (frame ? mode !== 'profile' : !['chat', 'community'].includes(mode)) ||
        (mode !== 'chat' && req.body.threadId !== undefined)) throw invalid();
    if (req.params.ndcId === '0' && mode !== 'chat') throw membersOnly();
    if (mode === 'chat') identifier(req.body.threadId);
    const ctx = await context(req, true);
    const { client, base, ndcId, section } = ctx;
    await exclusive(client, async () => {
      const threadId = mode === 'chat' ? await thread(client, ndcId, req.body.threadId) : undefined;
      if (id) {
        const detail = await client.request(base + '/' + section.path + '/' + id);
        const owned = storeEntry(detail[section.field], section, ndcId, 0, true);
        if (!owned || owned.id !== id) throw unavailable();
      }
      const path = frame ? '/avatar-frame/apply' : '/chat/thread/apply-bubble';
      const body = frame ? { frameId: id, applyToAll: 0 } :
        { bubbleId: id, applyToAll: threadId ? 0 : 1, ...(threadId ? { threadId } : {}) };
      if (client.closed) throw new ServiceError('Sessão encerrada.', 401);
      try {
        await client.request(base + path, { method: 'POST', body });
        let observed;
        if (frame) {
          const profile = await self(client, ndcId);
          const visible = profile.avatarFrame || profile.iconFrame;
          observed = visible ? visible.frameId : profile.iconFrameId;
          // An omitted field is not confirmation of removal.
          if (!visible && !profile.iconFrameId && (profile.avatarFrame === null || profile.iconFrame === null)) observed = null;
          // Some older releases omit the frame object on the own-profile endpoint.
          if (id && !visible && observed === undefined) {
            const detail = await client.request(base + '/' + section.path + '/' + id);
            if (detail.avatarFrame?.isActivated && detail.avatarFrame.frameId === id) observed = id;
          }
        } else {
          observed = (await collection(ctx, 0, threadId)).active;
        }
        if (observed !== id) throw cannotVerify();
      } catch (e) {
        if (e.status === 401) throw e;
        throw cannotVerify();
      } finally { invalidate(client); }
      res.json({ applied: true });
    });
  });
  return () => previews.clear();
}
