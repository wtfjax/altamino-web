// Reproduce the community's public home page, keeping its order, aliases and
// start page. The full Android configuration also has administrative settings
// and must never be sent to a browser.
const defaults = {
  'featured-default': 'featured', guidelines: 'guidelines', 'post-latest-feed': 'latest-posts',
  'chat-public-chats': 'public-chats', 'catalog-default': 'catalog', 'chat-default': 'my-chats',
  'topic-categories-default': 'blog-categories', 'leaderboards-default': 'leaderboards',
  'post-following-feed': 'following-feed', 'post-image-posts': 'image-posts',
  'post-polls': 'polls', 'post-questions': 'questions', 'post-blogs': 'blogs', 'shared-folder': 'shared-folder',
};
const labels = {
  guidelines: 'Diretrizes', featured: 'Destaques', 'latest-posts': 'Feed de recentes',
  'public-chats': 'Chats públicos', catalog: 'Wiki', 'blog-categories': 'Categorias de tópicos',
  'my-chats': 'Meus chats', 'following-feed': 'Seguindo', 'image-posts': 'Imagens',
  blogs: 'Blogs', polls: 'Enquetes', questions: 'Perguntas', leaderboards: 'Ranking',
  'shared-folder': 'Pasta compartilhada', 'chat-thread': 'Chat', 'blog-category': 'Categoria',
  blog: 'Publicação', item: 'Wiki', link: 'Link externo', quizzes: 'Quizzes',
};
const aliases = { 'community-guideline': 'guidelines', wiki: 'catalog', 'wiki-entry': 'item', 'latest-feed': 'latest-posts' };
const validKey = value => typeof value === 'string' && /^[a-z0-9_-]{1,100}$/i.test(value);
const arr = a => Array.isArray(a) ? a : [];
const title = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim().slice(0, 72) : '';
export const themeColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : undefined;

function levelTable(ranking) {
  if (ranking?.enabled === false) return null;
  const levels = [];
  for (const row of arr(ranking?.rankingTable).slice(0, 100)) {
    if (!Number.isSafeInteger(row?.level) || row.level < 1 || row.level > 100 ||
        !Number.isSafeInteger(row.reputation) || row.reputation < 0 || levels.some(r => r.level === row.level)) continue;
    levels.push({ level: row.level, rep: row.reputation, title: title(row.title) });
  }
  return levels.sort((a, b) => a.level - b.level);
}

function enabled(kind, modules) {
  const on = x => x?.enabled !== false;
  switch (kind) {
    case 'featured': return on(modules.featured);
    case 'chat-thread':
    case 'public-chats': return on(modules.chat) && on(modules.chat?.publicChat);
    case 'my-chats': return on(modules.chat);
    case 'catalog': return on(modules.catalog);
    case 'blog-categories':
    case 'blog-category': return on(modules.topicCategories);
    case 'leaderboards': return on(modules.ranking) && modules.ranking?.leaderboardEnabled !== false;
    case 'shared-folder': return on(modules.sharedFolder);
    case 'latest-posts':
    case 'following-feed': return on(modules.post);
    case 'image-posts': case 'questions': case 'blogs': case 'polls': case 'quizzes': {
      const name = { 'image-posts': 'image', questions: 'question', blogs: 'blog', polls: 'poll', quizzes: 'quiz' }[kind];
      return on(modules.post) && on(modules.post?.postType?.[name]);
    }
    default: return true;
  }
}
function pageTarget(page, ndcId) {
  const url = typeof page.url === 'string' ? page.url.trim() : '';
  if (!url) return Object.hasOwn(defaults, page.id) ? { kind: defaults[page.id] } : undefined;
  const native = /^ndc:\/\/(?:x\d+\/)?([\w-]+)(?:\/([\w-]{1,100}))?\/?(?:[?#].*)?$/i.exec(url);
  if (native) {
    const explicit = /^ndc:\/\/x(\d+)\//i.exec(url);
    if (explicit && Number(explicit[1]) !== ndcId) return;
    const type = native[1].toLowerCase();
    const kind = Object.hasOwn(aliases, type) ? aliases[type] : type;
    if (['chat-thread', 'blog-category', 'blog', 'item'].includes(kind)) {
      return validKey(native[2]) ? { kind, ref: native[2] } : undefined;
    }
    if (kind !== 'link' && Object.hasOwn(labels, kind) && !native[2]) return { kind };
    return;
  }
  // A custom web tab is always an explicit external link, never an embedded page.
  if (!url.startsWith('https://') || url.length > 1200) return;
  try {
    const dest = new URL(url);
    if (dest.username || dest.password || dest.port || !dest.hostname.includes('.') ||
        /(?:^|\.)(localhost|local|internal|home|test|invalid)$|^\d+\./i.test(dest.hostname)) return;
    return { kind: 'link', url: dest.href };
  } catch { return; }
}

export function communityHome(raw) {
  const config = raw.configuration || {};
  const modules = config.module || {};
  const feature = modules.featured || {};
  const appearance = config.appearance || {};
  const pages = new Map();
  for (const page of [...arr(config.page?.defaultList), ...arr(config.page?.customList)]) {
    if (validKey(page?.id)) pages.set(page.id, page);
  }
  const list = arr(appearance.homePage?.navigation);
  const used = new Set(), tabs = [];
  function add(item) {
    const key = typeof item === 'string' ? item : item?.id;
    if (!validKey(key) || used.has(key) || item?.enabled === false || item?.hidden) return;
    const page = pages.get(key) || { id: key };
    if (page.enabled === false || page.hidden) return;
    const target = pageTarget(page, raw.ndcId);
    if (!target || !enabled(target.kind, modules)) return;
    const label = title(item.alias) || title(page.alias) || title(page.originalTitle) || labels[target.kind];
    tabs.push({ key, label, ...target, ...(item.isStartPage === true ? { start: true } : {}) });
    used.add(key);
  }
  for (const item of list.slice(0, 40)) add(item);
  if (!tabs.length && !Array.isArray(appearance.homePage?.navigation)) {
    // Legacy spaces predating configurable navigation.
    for (const key of ['featured-default', 'post-latest-feed', 'chat-public-chats']) add({ id: key });
  }
  const start = tabs.find(p => p.start) || tabs.find(p => p.kind === 'featured') || tabs[0];
  for (const p of tabs) if (p !== start) delete p.start;
  if (start) start.start = true;
  return {
    tabs, layout: Number.isSafeInteger(feature.layout) ? feature.layout : 1,
    members: feature.memberEnabled !== false, highlights: feature.postEnabled !== false,
    chats: feature.publicChatRoomEnabled === true && enabled('public-chats', modules),
    levels: levelTable(modules.ranking),
    posts: enabled('latest-posts', modules), canBlog: enabled('blogs', modules),
    tint: themeColor(appearance.leftSidePanel?.style?.iconColor),
  };
}
