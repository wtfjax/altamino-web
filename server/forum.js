import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { identifier, scope } from './protocol.js';
import { ServiceError } from './upstream.js';
import { safeThread } from './chat-model.js';
import { registerRoomTools } from './chat-tools.js';
import { registerProfiles } from './profiles.js';
import { registerDirectChats } from './direct-chats.js';
import { attachTheme, registerCommunityArt } from './community-art.js';
import { registerSections } from './community-sections.js';
import { registerShop } from './shop.js';
import { commentCard, mediaUrl, positiveId, postCard, publicSpace, rankPosts, requiredText, spaceCard } from './forum-model.js';

const languages = new Set(['pt', 'en', 'es', 'ru', 'fr', 'ar', 'zh-Hans']);
const orders = new Set(['new', 'hot', 'top']);
const invalid = () => new ServiceError('Filtro inválido.', 400);
const forbidden = () => new ServiceError('Entre nesta comunidade para acessar o conteúdo.', 403);
const missing = () => new ServiceError('Esta publicação não está disponível.', 404);
const pageOffset = (v = '0') => {
  if (typeof v !== 'string' || !/^(?:0|[1-9]\d{0,4})$/.test(v) || Number(v) > 10000) throw invalid();
  return Number(v);
};
const language = v => {
  if (v === undefined) return 'pt';
  if (!languages.has(v)) throw invalid();
  return v;
};
const queryText = (v = '') => requiredText(v, 100, 'Termo de busca', true);
const rows = (data, key) => {
  if (!Array.isArray(data?.[key])) throw new ServiceError('O AltAmino não retornou os dados esperados.');
  return data[key];
};
const pageSize = 24;
const chatSize = 25;
const discussionSize = 20;
const feedCommunities = 6;
const mergedSize = 8;
const singleSize = 20;

// De-duplicate simultaneous reads (also useful with React StrictMode). Each signed
// session has a separate cache, collected with its client. No disk persistence.
function readCache() {
  const clients = new WeakMap();
  function read(client, key, seconds, load) {
    if (!clients.has(client)) clients.set(client, new Map());
    const cache = clients.get(client);
    const now = Date.now();
    for (const [key, entry] of cache) if (entry.expires <= now) cache.delete(key);
    if (cache.has(key)) return cache.get(key).promise;
    if (cache.size >= 48) cache.delete(cache.keys().next().value);
    const entry = { expires: now + seconds * 1000 };
    entry.promise = Promise.resolve().then(load).catch(error => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
    return entry.promise;
  }
  return { read, forget: (client, key) => clients.get(client)?.delete(key), clear: client => clients.delete(client) };
}

export function registerForum(app, { viewer, session, guestFactory }) {
  let guest;
  const reader = req => viewer(req)?.client || (guest ??= guestFactory());
  const { read, forget, clear } = readCache();
  function invalidate(client) {
    clear(client);
    if (guest) clear(guest);
  }

  async function discover(client, { language: lang, q, kind = 'trending', cursor, start } = {}) {
    if (!['trending', 'popular', 'emerging'].includes(kind)) throw invalid();
    const term = queryText(q);
    const params = new URLSearchParams({ language: language(lang), size: String(pageSize), start: String(pageOffset(start)) });
    if (term) params.set('q', term);
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || cursor.length > 512 || /[\x00-\x20\x7f]/.test(cursor)) throw invalid();
      params.set('pageToken', cursor);
    }
    const path = '/g/s/community/' + (term ? 'search' : kind) + '?' + params;
    return read(client, path, 55, async () => {
      const data = await client.request(path);
      const entries = rows(data, 'communityList');
      const communities = entries.filter(publicSpace).map(c => spaceCard(c)).filter(Boolean);
      // A one-page catalog can be counted exactly after redacting unlisted rooms.
      const total = Number.isSafeInteger(data.allItemCount) && data.allItemCount > entries.length
        ? data.allItemCount : communities.length;
      return {
        communities, total,
        cursor: typeof data.paging?.nextPageToken === 'string' ? data.paging.nextPageToken : null,
      };
    });
  }

  async function joined(client) {
    return read(client, 'mine', 30, async () => {
      const cards = new Map();
      const seen = new Set();
      let start = 0;
      while (start <= 10000) {
        const data = await client.request('/g/s/community/joined?v=1&start=' + start + '&size=100');
        const list = rows(data, 'communityList');
        for (const raw of list) {
          const card = spaceCard(raw, { member: true });
          if (card) cards.set(card.ndcId, card);
        }
        const next = data.paging?.nextPageToken;
        if (!list.length || !next || seen.has(next)) break;
        seen.add(next);
        start += list.length;
      }
      return Array.from(cards.values());
    });
  }
  async function info(client, rawId, requireContent = true) {
    const id = positiveId(rawId);
    const path = scope(id) + '/community/info';
    const community = await read(client, path, 30, async () => {
      const data = await client.request(path);
      const item = data.community;
      const member = client !== guest && (data.isCurrentUserJoined === true || item?.membershipStatus === 1);
      if (item?.ndcId !== id || (!member && !publicSpace(item))) throw new ServiceError('Comunidade indisponível.', 404);
      const result = spaceCard({ ...item, membershipStatus: member ? 1 : 0 }, { details: true, member });
      attachTheme(result, item);
      if (!result) throw new ServiceError('Comunidade indisponível.', 404);
      return result;
    });
    if (requireContent && !community.open) throw forbidden();
    return community;
  }

  async function page(client, community, start, size, q, refresh) {
    const params = new URLSearchParams({ start: String(start), size: String(size) });
    if (q) params.set('q', q);
    const path = scope(community.ndcId) + '/feed/blog-all?' + params;
    if (refresh) forget(client, path);
    return read(client, path, 20, async () => {
      const data = await client.request(path);
      const raw = rows(data, 'blogList');
      return { posts: raw.map(b => postCard(b, community)).filter(Boolean),
        more: data.paging ? Boolean(data.paging.nextPageToken) : raw.length === size };
    });
  }

  async function item(client, rawId, key) {
    const ndcId = positiveId(rawId);
    const id = identifier(key);
    const path = scope(ndcId) + '/blog/' + id;
    const community = await info(client, ndcId);
    const post = await read(client, path, 15, async () => {
      const data = await client.request(path);
      const result = postCard(data.blog || data.item, community);
      if (!result || result.id !== id) throw missing();
      return result;
    });
    return { path, post, community };
  }

  const rememberContact = registerDirectChats(app, { session, info });
  registerRoomTools(app, { session, info, pageOffset, rows });
  registerProfiles(app, { session, reader, info, read, pageOffset, rows, rememberContact });
  const releaseThemes = registerCommunityArt(app, { reader, info });
  registerSections(app, { reader, info, read, pageOffset, rows });
  const releaseShop = registerShop(app, { reader, session, info, read, pageOffset, rows, invalidate });
  app.get('/api/communities', session, async (req, res) => {
    res.json({ communities: await joined(req.session.client) });
  });
  app.get('/api/discover', async (req, res) => res.json(await discover(reader(req), req.query)));
  app.get('/api/spaces/:ndcId', async (req, res) => {
    res.json({ community: await info(reader(req), req.params.ndcId, false) });
  });
  app.get('/api/feed', rateLimit({ windowMs: 60000, limit: 45, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Aguarde um instante antes de atualizar o feed.' } }), async (req, res) => {
    const client = reader(req);
    const { sort = 'hot', source = 'trending', ndcId, language: lang } = req.query;
    const start = pageOffset(req.query.start);
    const group = pageOffset(req.query.group);
    const q = queryText(req.query.q);
    if (!orders.has(sort) || !['trending', 'joined', 'popular'].includes(source)) throw invalid();
    let spaces, total = 1;
    if (ndcId !== undefined) {
      if (group) throw invalid();
      spaces = [await info(client, ndcId)];
    }
    else if (source === 'joined') {
      if (!req.session) throw new ServiceError('Entre para ver seu feed.', 401);
      const mine = await joined(client);
      total = mine.length;
      spaces = mine.slice(group * feedCommunities, (group + 1) * feedCommunities);
    } else {
      const index = group * feedCommunities;
      const offset = index % pageSize;
      const catalog = await discover(client, { language: lang, kind: source, start: String(index - offset) });
      total = catalog.total;
      spaces = catalog.communities.slice(offset, offset + feedCommunities).filter(c => c.open);
    }
    const size = ndcId ? singleSize : mergedSize;
    // Each batch reads at most six communities, including for large accounts.
    // The client cycles batches and skips ones that have no more posts.
    const groups = Math.max(1, Math.ceil(total / feedCommunities));
    const results = await Promise.allSettled(spaces.map(c => page(client, c, start, size, q, req.query.refresh === '1')));
    const failed = results.filter(r => r.status === 'rejected');
    const expired = failed.find(r => r.reason?.status === 401);
    if (expired || (failed.length && failed.length === results.length)) throw (expired || failed[0]).reason;
    const pages = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    const posts = rankPosts(pages.flatMap(p => p.posts), sort);
    res.json({ posts, group, groups, more: pages.some(p => p.more) && start + size <= 10000, next: start + size,
      partial: failed.length > 0, sources: spaces.map(s => s.name) });
  });

  app.get('/api/posts/:ndcId/:id', async (req, res) => {
    const { post, community } = await item(reader(req), req.params.ndcId, req.params.id);
    res.json({ post, community });
  });
  async function comments(req, res) {
    const client = reader(req);
    const start = pageOffset(req.query.start);
    const reply = req.params.commentId ? '/' + identifier(req.params.commentId) + '/response' : '';
    const { path, community } = await item(client, req.params.ndcId, req.params.id);
    const url = path + '/comment' + reply + '?sort=newest&size=' + discussionSize + '&start=' + start;
    const result = await read(client, url, 8, async () => {
      const data = await client.request(url);
      const raw = rows(data, 'commentList');
      return { comments: raw.map(c => commentCard(c, true, community)).filter(Boolean), more: raw.length === discussionSize, next: start + discussionSize };
    });
    res.json(result);
  }
  app.get('/api/posts/:ndcId/:id/comments', comments);
  app.get('/api/posts/:ndcId/:id/comments/:commentId', session, comments);

  app.post('/api/spaces/:ndcId/join', session, async (req, res) => {
    const client = req.session.client;
    const community = await info(client, req.params.ndcId, false);
    if (community.joined) return res.json({ joined: true });
    const path = scope(community.ndcId) + '/community/';
    const application = community.joinType === 1;
    if (community.joinType !== 0 && !application) throw forbidden();
    if ((application ? 'request' : 'join') !== req.body?.action) {
      throw new ServiceError('A regra de entrada mudou. Atualize a página e confira a comunidade.', 409);
    }
    const message = requiredText(req.body?.message ?? '', 500, 'Texto', true);
    const result = await client.request(path + (application ? 'membership-request' : 'join'),
      { method: 'POST', body: application ? { message } : {} });
    invalidate(client);
    const status = result.communityMembershipRequest?.status;
    if (application && status === 1) return res.json({ joined: false, pending: true });
    if (!result.userProfile && status !== 2) throw new ServiceError('O serviço não confirmou sua entrada. Atualize antes de tentar novamente.');
    res.json({ joined: true });
  });

  app.post('/api/posts/:ndcId', session, async (req, res) => {
    const client = req.session.client;
    const title = requiredText(req.body?.title, 300, 'Título');
    const content = requiredText(req.body?.content ?? '', 20000, 'Texto', true);
    const urls = req.body?.images ?? [];
    if (!Array.isArray(urls) || urls.length > 8 || urls.some(url => !mediaUrl(url))) throw new ServiceError('Use imagens enviadas ao AltAmino.', 400);
    const community = await info(client, req.params.ndcId);
    if (!community.joined) throw forbidden();
    res.json(await publish(client, community, title, content, urls));
  });

  async function publish(client, community, title, content, urls = []) {
    if (community.home?.canBlog === false) throw new ServiceError('Esta comunidade não permite blogs.', 403);
    const result = await client.request(scope(community.ndcId) + '/blog', { method: 'POST',
      body: { title, content, type: 0, mediaList: urls.map(url => [100, mediaUrl(url), null, null]), extensions: { privilegeOfCommentOnPost: 1 } } });
    invalidate(client);
    const post = postCard(result.blog, community);
    if (!post) throw new ServiceError('O AltAmino não confirmou a publicação. Confira o feed antes de enviar de novo.');
    return { post };
  }

  async function memberPost(req) {
    const client = req.session.client;
    const data = await item(client, req.params.ndcId, req.params.id);
    if (!data.community.joined) throw forbidden();
    return { ...data, client };
  }
  app.post('/api/posts/:ndcId/:id/link', session, async (req, res) => {
    const client = req.session.client;
    const { post, community } = await item(client, req.params.ndcId, req.params.id);
    res.json({ url: await postLink(client, post, community) });
  });

  async function postLink(client, post, community) {
    if (!community.public) throw new ServiceError('A comunidade é restrita.', 403);
    const data = await client.request(scope(community.ndcId) + '/link-resolution',
      { method: 'POST', body: { objectId: post.id, objectType: post.type === 2 ? 2 : 1 } });
    const link = (data.linkInfoV2 ?? data.linkInfo)?.extensions?.linkInfo;
    if (link?.objectId !== post.id || Number(link.ndcId) !== community.ndcId || !/^[a-zA-Z0-9]{6,32}$/.test(link.shortCode || '')) {
      throw new ServiceError('Não foi possível gerar o link do AltAmino.');
    }
    return 'https://altamino.top/p/' + link.shortCode;
  }

  // The Android server accepts blog posts, but not the old native repost type.
  // Keep the exact preview scoped to this session. A confirmation can be sent once.
  const previews = new WeakMap();
  app.post('/api/posts/:ndcId/:id/repost/preview', session, async (req, res) => {
    const { client, path, post, community } = await memberPost(req);
    if (community.home?.canBlog === false) throw new ServiceError('Esta comunidade não permite blogs.', 403);
    const url = await postLink(client, post, community);
    const plain = text => text.replace(/\[[^\]\n]*\]/g, '').replace(/\s+/g, ' ').trim();
    const title = 'Repost • ' + [...(plain(post.title) || 'Publicação de ' + plain(post.author.nickname))].slice(0, 145).join('');
    const credit = 'Publicação original de ' + (plain(post.author.nickname) || 'Membro') + '\n' + url;
    const confirmation = randomUUID();
    const expires = Date.now() + 5 * 60_000;
    previews.set(client, { confirmation, path, title, credit, expires });
    res.json({ confirmation, title, credit, url });
  });
  app.post('/api/posts/:ndcId/:id/repost', session, async (req, res) => {
    const note = requiredText(req.body?.note ?? '', 2000, 'Comentário', true);
    const { client, path, community } = await memberPost(req);
    const draft = previews.get(client);
    if (!draft || draft.path !== path || draft.confirmation !== req.body?.confirmation || Date.now() >= draft.expires) {
      throw new ServiceError('A prévia expirou. Abra o post e confira o link novamente.', 409);
    }
    previews.delete(client);
    if (!community.public) throw forbidden();
    res.json(await publish(client, community, draft.title, [note, draft.credit].filter(Boolean).join('\n\n')));
  });
  app.post('/api/posts/:ndcId/:id/review', session, async (req, res) => {
    const flagType = req.body?.reason;
    if (![0, 1, 2, 3, 4, 5, 200].includes(flagType)) throw invalid();
    const message = requiredText(req.body?.message ?? '', 2000, 'Detalhes', true);
    const { client, post, community } = await memberPost(req);
    if (post.author.uid === client.profile.uid) throw new ServiceError('Esta publicação é sua.', 400);
    await client.request(scope(community.ndcId) + '/flag', { method: 'POST',
      body: { objectId: post.id, objectType: post.type === 2 ? 2 : 1, flagType, message } });
    res.json({ sent: true });
  });
  app.post('/api/posts/:ndcId/:id/vote', session, async (req, res) => {
    const vote = req.body?.vote;
    if (![1, 0].includes(vote)) throw invalid();
    const { client, path } = await memberPost(req);
    await client.request(path + '/vote', vote === 0 ? { method: 'DELETE' } :
      { method: 'POST', body: { value: 4 } });
    invalidate(client);
    res.json({ vote });
  });
  app.post('/api/posts/:ndcId/:id/poll', session, async (req, res) => {
    const id = identifier(req.body?.optionId);
    const { client, path, post, community } = await memberPost(req);
    if (!post.poll?.options.some(o => o.id === id)) throw invalid();
    if (post.poll.end && Date.parse(post.poll.end) <= Date.now()) throw new ServiceError('A enquete terminou.', 409);
    const data = await client.request(path + '/poll/option/' + id + '/vote', { method: 'POST', body: { value: 1 } });
    invalidate(client);
    const updated = postCard(data.blog, community);
    if (!updated || updated.id !== post.id || !updated.poll?.options.some(o => o.id === id && o.selected)) {
      throw new ServiceError('Voto não confirmado. Atualize a enquete.');
    }
    res.json({ post: updated });
  });
  app.post('/api/posts/:ndcId/:id/comments', session, async (req, res) => {
    const content = requiredText(req.body?.content, 5000, 'Comentário');
    const respondTo = req.body?.respondTo != null ? identifier(req.body.respondTo) : undefined;
    const { client, path, community } = await memberPost(req);
    const result = await client.request(path + '/comment', { method: 'POST', body: { content, ...(respondTo ? { respondTo } : {}) } });
    invalidate(client);
    const comment = commentCard(result.comment, true, community);
    if (!comment) throw new ServiceError('Comentário não confirmado. Confira a conversa antes de enviar de novo.');
    res.json({ comment });
  });

  app.get('/api/spaces/:ndcId/chats', session, async (req, res) => {
    const client = req.session.client;
    const start = pageOffset(req.query.start);
    const community = await info(client, req.params.ndcId);
    if (!community.joined) throw forbidden();
    const data = await client.request(scope(community.ndcId) + '/chat/thread?type=public-all&start=' + start + '&size=' + chatSize);
    const raw = rows(data, 'threadList');
    const chats = raw.filter(c => c?.threadId && !c.status && !c.needHidden && !c.hidden && !c.isBlocked && !c.isBlocking &&
      (c.ndcId == null || c.ndcId === community.ndcId) && (c.type == null || c.type === 2)).map(c => ({
      threadId: c.threadId, title: c.title || 'Chat público', icon: mediaUrl(c.icon), membersCount: c.membersCount,
      membershipStatus: c.membershipStatus, live: Boolean(c.extensions?.channelType),
    }));
    res.json({ chats, more: raw.length === chatSize, next: start + chatSize });
  });
  app.post('/api/spaces/:ndcId/chats/:id/open', session, async (req, res) => {
    const client = req.session.client;
    const id = identifier(req.params.id);
    const community = await info(client, req.params.ndcId);
    if (!community.joined) throw forbidden();
    const path = scope(community.ndcId) + '/chat/thread/' + id;
    let { thread } = await client.request(path);
    if (thread?.threadId !== id || thread.status || thread.type !== 2) throw new ServiceError('Chat público indisponível.', 404);
    if (thread.membershipStatus !== 1) {
      if (req.body?.join !== true) throw new ServiceError('Confirme a entrada no chat para continuar.', 409);
      const result = await client.request(path + '/member/' + identifier(client.profile.uid), { method: 'POST', body: {} });
      if (result.membershipStatus !== 1) throw new ServiceError('O AltAmino não confirmou sua entrada.');
      ({ thread } = await client.request(path));
    }
    if (thread?.threadId !== id || thread.membershipStatus !== 1) throw new ServiceError('Não foi possível confirmar o acesso ao chat.');
    res.json({ chat: safeThread(thread) });
  });
  return () => { guest?.close(); releaseThemes(); releaseShop(); };
}
