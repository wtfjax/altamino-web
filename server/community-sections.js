import { scope } from './protocol.js';
import { ServiceError } from './http-client.js';
import { mediaUrl, person, pictures, postCard } from './forum-model.js';

const batch = 24;
const catalogRoot = '00000000-0000-0000-0000-000000000001';
const keyOK = value => typeof value === 'string' && /^[\w-]{1,100}$/.test(value);
const clean = (value, max = 200) => typeof value === 'string'
  ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/gu, '').trim().slice(0, max) : '';
const value = n => Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
const unavailable = () => new ServiceError('Esta seção não está disponível nesta comunidade.', 404);
const noPermission = () => new ServiceError('Participe da comunidade para abrir esta seção.', 403);
const filterTypes = new Map([['blogs', 0], ['image-posts', 7], ['questions', 3], ['polls', 4], ['quizzes', 6]]);
function paging(data, entries, offset, size) {
  const next = offset + entries.length;
  const more = next <= 10000 && entries.length > 0 && (Number.isSafeInteger(data.allItemCount)
    ? data.allItemCount > next : data.paging ? Boolean(data.paging.nextPageToken) : entries.length >= size);
  return { next, more };
}
function presentation(raw, community) {
  const p = postCard(raw, community);
  if (!p) return null;
  // The reader obtains the full post from its own endpoint when opened.
  return { id: p.id, type: p.type, title: p.title, content: p.content.slice(0, 240), cover: p.images[0]?.url,
    author: p.author, date: p.date, pinned: Boolean(p.pinned), comments: p.comments, votes: p.votes };
}
function allowed(row, c) {
  return row && !row.status && !row.needHidden && !row.hidden && !row.isBlocked && !row.isBlocking &&
    (row.ndcId == null || row.ndcId === c.ndcId);
}
function profile(p, community) {
  if (!allowed(p, community) || !clean(p.nickname) || p.isBot) return null;
  return person(p, community);
}
function guideline(g) {
  return { content: clean(g?.content, 100000), images: pictures(g?.mediaList) };
}

export function registerSections(app, { reader, info, read, pageOffset, rows }) {
  app.get('/api/spaces/:ndcId/sections/:key', async (req, res) => {
    const client = reader(req);
    const c = await info(client, req.params.ndcId);
    const home = c.home;
    const tab = home?.tabs.find(t => t.key === req.params.key);
    if (!tab) throw unavailable();
    const start = pageOffset(req.query.start);
    const view = req.query.view || 'main';
    const size = batch;
    const query = 'start=' + start + '&size=' + size;
    const get = (route, ttl = 30) => {
      const path = scope(c.ndcId) + '/' + route;
      return read(client, path, ttl, () => client.request(path));
    };
    const featured = async (offset = 0) => {
      if (!home.highlights) return { items: [], more: false, next: 0 };
      const result = await get('feed/featured?start=' + offset + '&size=' + size);
      const records = rows(result, 'featuredList');
      const items = records.filter(r => r && !r.needHidden && !r.status && !r.hidden && !r.isBlocked && !r.isBlocking &&
        (r.ndcId == null || String(c.ndcId) === String(r.ndcId)))
        .map(r => presentation(r.refObject, c)).filter(Boolean);
      return { items, ...paging(result, records, offset, size) };
    };
    const cards = (data, key = 'blogList') => {
      const records = rows(data, key);
      return { items: records.map(row => presentation(row, c)).filter(Boolean), ...paging(data, records, start, size) };
    };
    if (tab.kind === 'featured') {
      if ((view === 'members' || view === 'featured-members') && home.members) {
        const kind = view === 'members' ? 'recent' : 'featured';
        const data = await get('user-profile?type=' + kind + '&size=12&start=' + start, 60);
        const list = rows(data, 'userProfileList');
        const people = list.map(p => profile(p, c)).filter(Boolean);
        return res.json({ people, ...paging(data, list, start, 12) });
      }
      if (view === 'chats' && home.chats) {
        if (!c.joined || !req.session) throw noPermission();
        const data = await get('live-layer/speed-dial-public?start=' + start + '&size=5&v=2', 20);
        const list = rows(data, 'threadList');
        const chats = list.filter(t => allowed(t, c) && t.type === 2 && keyOK(t.threadId)).map(t => ({
          threadId: t.threadId, title: clean(t.title) || 'Chat público', icon: mediaUrl(t.icon),
          membersCount: value(t.membersCount), live: !!t.extensions?.channelType,
          membershipStatus: t.membershipStatus === 1 ? 1 : 0,
        }));
        return res.json({ chats, ...paging(data, list, start, 5) });
      }
      if (view === 'archive' && home.highlights) {
        return res.json(cards(await get('feed/featured-more?' + query)));
      }
      if (view === 'main') return res.json(await featured(start));
      throw unavailable();
    }
    if (tab.kind === 'guidelines') {
      const language = /^[a-z]{2}(?:-\w{2,6})?$/i.test(c.language) ? c.language : 'pt';
      const [local, global, highlights] = await Promise.allSettled([
        get('community/guideline', 180),
        get('community/official-guideline?language=' + encodeURIComponent(language), 300),
        home.tabs.some(t => t.kind === 'featured') ? featured() : { items: [] },
      ]);
      for (const entry of [local, global, highlights]) if (entry.status === 'rejected' && entry.reason?.status === 401) throw entry.reason;
      if (local.status === 'rejected' && global.status === 'rejected') throw local.reason;
      const pins = highlights.value?.items.filter(p => p.pinned) || [];
      return res.json({
        local: guideline(local.value?.communityGuideline), official: guideline(global.value?.officialGuideline),
        partial: local.status === 'rejected' || global.status === 'rejected', pins,
      });
    }
    if (tab.kind === 'catalog' || tab.kind === 'blog-categories' || tab.kind === 'blog-category') {
      const wiki = tab.kind === 'catalog';
      if (tab.kind === 'blog-category') {
        return res.json(cards(await get('blog-category/' + tab.ref + '/blog-list?' + query)));
      }
      const offset = pageOffset(req.query.categoryStart);
      const data = await get(wiki ? 'item-category' : 'blog-category?start=' + offset + '&size=100', 90);
      const raw = rows(data, wiki ? 'itemCategoryList' : 'blogCategoryList');
      const categories = [];
      function addCategory(row, all = false) {
        if (!allowed(row, c) || !keyOK(row.categoryId)) return;
        const root = wiki && row.categoryId === catalogRoot;
        if (categories.some(k => k.id === row.categoryId)) return;
        const title = all ? 'Todas as wikis' : root ? 'Catálogo' : clean(row.label, 100);
        if (!title) return;
        categories.push({ id: row.categoryId, title, count: value(wiki ? row.itemsCount : row.blogsCount),
          icon: mediaUrl(row.icon) || pictures(row.mediaList)[0]?.url, description: clean(row.content, 220),
          parent: keyOK(row.parentCategoryId) && !all ? row.parentCategoryId : undefined, root, all });
      }
      for (const row of raw) addCategory(row);
      if (wiki) addCategory(data.allEntriesItemCategory, true);
      const id = req.query.category;
      if (id === undefined) return res.json({ categories, ...(!wiki ? paging(data, raw, offset, 100) : { more: false, next: 0 }) });
      if (!keyOK(id) || !categories.some(k => k.id === id)) throw unavailable();
      const path = wiki ? 'item-category/' + id + '/list?' : 'blog-category/' + id + '/blog-list?';
      return res.json(cards(await get(path + query), wiki ? 'itemList' : 'blogList'));
    }
    if (tab.kind === 'leaderboards') {
      const mode = String(req.query.period || '1');
      if (!['1', '2', '3', '4'].includes(mode)) throw new ServiceError('Período inválido.', 400);
      const data = await get('community/leaderboard?rankingType=' + mode + '&' + query, 60);
      const raw = rows(data, 'userProfileList');
      const people = raw.map((p, i) => {
        const row = profile(p, c);
        return row && { ...row, position: start + i + 1,
          score: value(mode === '4' ? p.consecutiveCheckInDays : mode === '3' ? p.reputation : p.activeTime / 60) };
      }).filter(Boolean);
      return res.json({ people, ...paging(data, raw, start, size) });
    }
    if (tab.kind === 'shared-folder') {
      if (view === 'folders') {
        const data = await get('shared-folder/folders?' + query, 60);
        const raw = rows(data, 'folderList');
        const folders = raw.filter(f => allowed(f, c) && keyOK(f.folderId)).map(f => ({
          id: f.folderId, title: clean(f.title, 120) || 'Álbum', count: value(f.filesCount),
        }));
        return res.json({ folders, ...paging(data, raw, start, size) });
      }
      const album = req.query.folder;
      if (album !== undefined && !keyOK(album)) throw unavailable();
      const data = await get('shared-folder/' + (album ? 'folders/' + album + '/' : '') + 'files?' + query);
      const raw = rows(data, 'fileList');
      const images = raw.filter(f => allowed(f, c) && keyOK(f.fileId)).map(f => {
        const url = pictures([f.media])[0]?.url;
        return url ? { url, key: f.fileId, title: clean(f.title), author: person(f.author, c) } : null;
      }).filter(Boolean);
      return res.json({ images, ...paging(data, raw, start, size) });
    }
    if (tab.kind === 'following-feed') {
      if (!c.joined || !req.session) throw noPermission();
      const data = await get('feed/blog-following?' + query, 20);
      const raw = rows(data, 'blogList');
      return res.json({ posts: raw.map(b => postCard(b, c)).filter(Boolean), ...paging(data, raw, start, size) });
    }
    if (filterTypes.has(tab.kind)) {
      // The service has a chronological feed, but no type filter. Scan a bounded
      // number of pages and advance by the actual number of entries examined.
      const type = filterTypes.get(tab.kind);
      const posts = [];
      let next = start, more = true;
      for (let n = 0; n < 3 && posts.length < 8 && more; n++) {
        const data = await get('feed/blog-all?start=' + next + '&size=32', 35);
        const raw = rows(data, 'blogList');
        for (const b of raw) {
          const p = postCard(b, c);
          if (p && p.type === type) posts.push(p);
        }
        ({ next, more } = paging(data, raw, next, 32));
      }
      return res.json({ posts, more, next });
    }
    if (tab.kind === 'chat-thread') {
      if (!c.joined || !req.session) throw noPermission();
      const { thread } = await get('chat/thread/' + tab.ref, 10);
      if (!allowed(thread, c) || thread.threadId !== tab.ref || thread.type !== 2) throw unavailable();
      return res.json({ chats: [{ threadId: thread.threadId, title: clean(thread.title) || tab.label,
        membersCount: value(thread.membersCount), icon: mediaUrl(thread.icon), live: !!thread.extensions?.channelType,
        membershipStatus: thread.membershipStatus === 1 ? 1 : 0 }], more: false, next: 0 });
    }
    throw unavailable();
  });
}
