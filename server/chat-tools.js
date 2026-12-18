import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { scope, identifier } from './protocol.js';
import { person, positiveId } from './forum-model.js';
import { ServiceError } from './upstream.js';

const base = '/api/chats/:id';
const forbidden = () => new ServiceError('Esta ação exige participação no chat.', 403);
const changed = () => new ServiceError('A conversa, o destinatário ou o saldo mudou. Confira os dados novamente.', 409);
const expired = () => new ServiceError('A confirmação expirou. Confira novamente antes de enviar.', 409);
const missingCall = () => new ServiceError('Entre na chamada desta conversa para convidar.', 409);
const count = 30;
const validCoins = n => Number.isSafeInteger(n) && n >= 1 && n <= 500;

function target(req) {
  const id = req.method === 'GET' ? req.query.ndcId : req.body?.ndcId;
  const ndcId = id === 0 || id === '0' ? 0 : positiveId(id);
  const threadId = identifier(req.params.id);
  return { client: req.session.client, ndcId, threadId, endpoint: scope(ndcId) + '/chat/thread/' + threadId };
}

async function thread({ client, endpoint, ndcId, threadId }) {
  const { thread: chat } = await client.request(endpoint);
  if (!chat || chat.threadId !== threadId || chat.membershipStatus !== 1 || chat.status || chat.isBlocked ||
      chat.isBlocking || chat.needHidden || chat.hidden || (chat.ndcId != null && chat.ndcId !== ndcId)) throw forbidden();
  return chat;
}

export function registerRoomTools(app, { session, info, pageOffset, rows }) {
  async function members(room, start) {
    const { client, ndcId, endpoint } = room;
    const community = ndcId ? await info(client, ndcId) : { ndcId: 0, joined: true };
    if (!community.joined) throw forbidden();
    const data = await client.request(endpoint + '/member?type=default&size=' + count + '&start=' + start);
    const list = rows(data, 'memberList');
    const people = list.filter(p => p && p.membershipStatus === 1 && !p.isBot && p.nickname)
      .map(p => person(p, community)).filter(p => !!p.uid);
    const next = start + list.length;
    return { people, more: list.length > 0 && next <= 10000 && (data.paging ? !!data.paging.nextPageToken : list.length >= count), next };
  }

  app.get(base + '/members', session, async (req, res) => {
    const room = target(req);
    const start = pageOffset(req.query.start);
    await thread(room);
    res.json(await members(room, start));
  });

  app.post(base + '/invite', session, rateLimit({ windowMs: 60_000, limit: 12, legacyHeaders: false,
    message: { error: 'Aguarde antes de enviar mais convites.' } }), async (req, res) => {
    const room = target(req);
    const { client, ndcId, threadId, endpoint } = room;
    const uid = identifier(req.body?.uid);
    const start = pageOffset(String(req.body?.start ?? 0));
    if (uid === client.profile.uid || req.body?.confirm !== true) throw forbidden();
    const call = client.activeCall;
    if (!call || call.threadId !== threadId || call.ndcId !== ndcId) throw missingCall();
    await thread(room);
    const { people } = await members(room, start);
    if (!people.some(p => p.uid === uid)) throw forbidden();
    if (client.activeCall !== call) throw missingCall();
    await client.request(endpoint + '/member/' + uid + '/invite-av-chat', { method: 'POST', body: {} });
    res.json({ sent: true });
  });
}

export function registerChatTips(app, { session, balance, exclusive, invalidate }) {
  const drafts = new WeakMap();
  async function recipient(room) {
    const chat = await thread(room);
    const host = person(chat.author, { ndcId: room.ndcId });
    if (!host.uid || host.uid !== chat.uid || !chat.author?.nickname) {
      throw new ServiceError('Não foi possível confirmar quem organiza este chat.', 409);
    }
    if (host.uid === room.client.profile.uid) throw new ServiceError('Você é o anfitrião deste chat. Não é possível enviar moedas a si mesmo.', 409);
    const options = Array.isArray(chat.tipInfo?.tipOptionList)
      ? [...new Set(chat.tipInfo.tipOptionList.map(item => item?.value).filter(validCoins))].slice(0, 5) : [];
    return { host: { uid: host.uid, nickname: host.nickname, icon: host.icon }, options };
  }
  app.get(base + '/tip', session, async (req, res) => {
    const room = target(req);
    const details = await recipient(room);
    res.json({ ...details, balance: await balance(room.client) });
  });
  app.post(base + '/tip/preview', session, async (req, res) => {
    const room = target(req);
    const { coins, uid } = req.body;
    if (!validCoins(coins)) throw new ServiceError('Escolha de 1 a 500 moedas inteiras.', 400);
    const { host } = await recipient(room);
    if (host.uid !== uid) throw changed();
    const total = await balance(room.client);
    if (coins > total) throw new ServiceError('Saldo insuficiente.', 409);
    const confirmation = randomUUID();
    drafts.set(room.client, { endpoint: room.endpoint, confirmation, uid: host.uid, name: host.nickname,
      coins, balance: total, expires: Date.now() + 120_000 });
    res.json({ host, coins, balance: total, confirmation });
  });
  app.post(base + '/tip', session, async (req, res) => {
    const room = target(req);
    const { client, endpoint } = room;
    const pending = drafts.get(client);
    if (!pending || pending.endpoint !== endpoint || pending.confirmation !== req.body?.confirmation ||
        pending.expires <= Date.now() || req.body?.coins !== pending.coins || pending.uid !== req.body?.uid) throw expired();
    drafts.delete(client);
    const result = await exclusive(client, async () => {
      const { host } = await recipient(room);
      if (host.uid !== pending.uid || host.nickname !== pending.name || pending.balance !== await balance(client)) throw changed();
      if (pending.expires <= Date.now()) throw expired();
      const uncertain = () => new ServiceError('Envio sem confirmação. Verifique o extrato antes de tentar novamente.', 502);
      let data;
      try {
        data = await client.request(endpoint + '/tipping', { method: 'POST', body: { coins: pending.coins } });
      } catch (e) {
        if (e instanceof ServiceError && e.status < 500) throw e;
        throw uncertain();
      } finally { invalidate(client); }
      if (!Number.isFinite(data?.tipInfo?.tippedCoins)) throw uncertain();
      return { sent: true, coins: pending.coins, host };
    });
    res.json(result);
  });
}
