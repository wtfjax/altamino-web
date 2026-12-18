import { rateLimit } from 'express-rate-limit';
import { scope, identifier } from './protocol.js';
import { ServiceError } from './upstream.js';
import { mediaUrl, requiredText, positiveId } from './forum-model.js';
import { safeThread } from './chat-model.js';

const namespace = id => id === '0' || id === 0 ? 0 : positiveId(id);
const permission = () => new ServiceError('Este perfil não está disponível para uma conversa.', 403);
const unable = () => new ServiceError('Não foi possível confirmar a conversa. Veja a lista de chats antes de tentar de novo.');

function contact(p, owner) {
  if (!p || typeof p.uid !== 'string' || !/^[\w-]{1,100}$/.test(p.uid) || p.uid === owner ||
      p.status || p.needHidden || p.isBlocked || p.isBlocking || !p.nickname || typeof p.nickname !== 'string') return null;
  return { uid: p.uid, nickname: p.nickname.slice(0, 100), icon: mediaUrl(p.icon),
    handle: typeof p.aminoId === 'string' ? p.aminoId.slice(0, 100) : undefined };
}

async function existing(client, ndcId, uid) {
  try {
    const result = await client.request(scope(ndcId) + '/chat/thread?type=exist-single&q=' + identifier(uid));
    if (!Array.isArray(result.threadList)) throw unable();
    return result.threadList[0] || null;
  } catch (error) {
    // The service uses its "MythicData" result specifically for a missing thread.
    // Never treat a network or permission error as authorisation to create a chat.
    if (error instanceof ServiceError && error.code === 1600) return null;
    throw error;
  }
}
function checked(thread, ndcId, person) {
  if (!thread?.threadId || thread.type !== 0 || thread.status || thread.needHidden ||
      thread.ndcId !== ndcId || ![1, 2].includes(thread.membershipStatus)) throw unable();
  const chat = safeThread(thread);
  if (!chat.title) chat.title = person.nickname;
  if (!chat.icon) chat.icon = person.icon;
  return chat;
}
export function registerDirectChats(app, { session, info }) {
  const invitations = new WeakMap();
  const contacts = new WeakMap();
  function remember(client, ndcId, profiles) {
    if (!contacts.has(client)) contacts.set(client, new Map());
    const known = contacts.get(client);
    for (const p of profiles) {
      known.set(ndcId + '/' + p.uid, { person: p, time: Date.now() });
      if (known.size > 180) known.delete(known.keys().next().value);
    }
  }
  app.get('/api/chats/people', session, async (req, res) => {
    const client = req.session.client;
    const ndcId = namespace(req.query.ndcId);
    if (ndcId && !(await info(client, ndcId)).joined) throw permission();
    const q = requiredText(req.query.q, 80, 'Apelido');
    const params = new URLSearchParams({ q, size: '20' });
    if (req.query.cursor) {
      const cursor = requiredText(req.query.cursor, 512, 'Página');
      params.set('pageToken', cursor);
    }
    const result = await client.request(scope(ndcId) + '/user-profile/search?' + params);
    if (!Array.isArray(result.userProfileList)) throw new ServiceError('O serviço não retornou os perfis.');
    const people = result.userProfileList.map(p => contact(p, client.profile.uid)).filter(Boolean);
    remember(client, ndcId, people);
    res.json({ people, cursor: result.paging?.nextPageToken || null });
  });

  app.post('/api/chats/direct', session, rateLimit({
    windowMs: 60000, limit: 25, legacyHeaders: false, standardHeaders: 'draft-8',
    message: { error: 'Aguarde um instante antes de abrir mais conversas.' },
  }), async (req, res) => {
    const client = req.session.client;
    const ndcId = namespace(req.body?.ndcId);
    const uid = identifier(req.body?.uid);
    const entry = contacts.get(client)?.get(ndcId + '/' + uid);
    if (uid === client.profile.uid || !entry) throw permission();
    if (Date.now() - entry.time > 10 * 60 * 1000) throw new ServiceError('Pesquise o perfil novamente para conferir o convite.', 409);
    if (ndcId && !(await info(client, ndcId)).joined) throw permission();
    if (invitations.has(client)) throw new ServiceError('Há um convite em andamento. Aguarde.', 409);
    invitations.set(client, true);
    try {
      let thread = await existing(client, ndcId, uid);
      if (!thread) {
        if (req.body?.invite !== true) return res.json({ needsInvitation: true });
        const result = await client.request(scope(ndcId) + '/chat/thread', {
          method: 'POST', body: { type: 0, inviteeUids: [uid] },
        });
        thread = result.thread;
      }
      res.json({ chat: checked(thread, ndcId, entry.person), ndcId });
    } finally { invitations.delete(client); }
  });
  return (client, ndcId, raw) => {
    const p = contact(raw, client.profile.uid);
    if (p) remember(client, ndcId, [p]);
  };
}
