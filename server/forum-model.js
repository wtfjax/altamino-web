// Conversion between AltAmino's Android API and the small public web responses.
// Never forward whole profiles, community configurations or moderation metadata.
import { ServiceError } from './upstream.js';
import { communityHome, themeColor } from './community-navigation.js';

const mediaHosts = new Set(['media.altamino.top', 's1.narvii.com', 'static.narvii.com']);
const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
// This Amino+ selection explicitly suppresses the ring and is absent from the public catalog.
const invisibleFrame = '9df31168-9453-4213-b234-f5413cb43353';
const compact = (s, size = 250) => typeof s === 'string'
  ? s.slice(0, size).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim() : '';
const count = v => Number.isSafeInteger(v) ? v : 0;
const list = value => Array.isArray(value) ? value : [];
const isoTime = s => typeof s === 'string' && Number.isFinite(Date.parse(s)) ? new Date(s).toISOString() : null;

export function mediaUrl(s) {
  if (typeof s !== 'string' || s.length > 1500) return;
  try {
    const url = new URL(s);
    if (url.username || url.password || url.port || !mediaHosts.has(url.hostname) || !['http:', 'https:'].includes(url.protocol)) return;
    url.protocol = 'https:';
    return url.href;
  } catch { return; }
}
export function pictures(...groups) {
  const result = [];
  for (const group of groups) for (const m of list(group)) {
    if (!Array.isArray(m) || m[0] !== 100) continue;
    const url = mediaUrl(m[1]);
    if (url && !result.some(p => p.url === url)) result.push({ url, key: compact(m[3], 64) });
    if (result.length === 50) return result;
  }
  return result;
}
export function person(author, community) {
  const result = { nickname: compact(author?.nickname, 100) || 'Membro', icon: mediaUrl(author?.icon) };
  const selected = author?.avatarFrame || author?.iconFrame;
  const frame = selected?.frameId === invisibleFrame ? undefined : selected;
  const frameIcon = mediaUrl(frame?.icon);
  const preview = typeof frame?.frameId === 'string' && idPattern.test(frame.frameId) && community?.ndcId ?
    '/api/shop/' + community.ndcId + '/frames/art/' + frame.frameId + '?start=0' : undefined;
  if (frameIcon || preview) result.frame = { icon: frameIcon, name: compact(frame.name, 100), preview };
  const levels = community?.home?.levels;
  if (levels !== null && community?.levelsEnabled !== false && !author?.extensions?.__disabledLevel__ &&
      Number.isSafeInteger(author?.level) && author.level > 0 && author.level <= 100 &&
      (author.ndcId == null || !community || author.ndcId === community.ndcId)) {
    result.level = author.level;
    if (Number.isFinite(author.reputation) && author.reputation >= 0) result.rep = Math.floor(author.reputation);
    const rank = levels?.find(r => r.level === author.level);
    if (rank?.title) result.rank = rank.title;
    const next = levels?.find(r => r.level === author.level + 1);
    if (rank && next && next.rep > rank.rep) { result.floor = rank.rep; result.next = next.rep; }
  }
  return result;
}

export function publicSpace(raw) {
  return raw?.hidden !== true && raw?.searchable !== false && (raw?.listedStatus == null || raw.listedStatus === 2)
    && [0, 1, null, undefined].includes(raw?.joinType) && (raw?.status ?? 0) === 0;
}

export function spaceCard(raw, { details = false, member = false } = {}) {
  if (!raw || !Number.isSafeInteger(raw.ndcId) || raw.ndcId < 1 || !compact(raw.name) || (raw.status ?? 0) !== 0) return null;
  const joined = member || raw.membershipStatus === 1;
  if (!joined && !publicSpace(raw)) return null;
  const allowed = joined || (raw.joinType ?? 0) === 0;
  return {
    ndcId: raw.ndcId, name: compact(raw.name, 110), icon: mediaUrl(raw.icon),
    ...(themeColor(raw.themePack?.themeColor) ? { themePack: { themeColor: themeColor(raw.themePack.themeColor) } } : {}),
    membersCount: count(raw.membersCount), language: compact(raw.primaryLanguage, 12),
    tagline: compact(raw.tagline, 200), joined, joinType: raw.joinType ?? 0,
    open: allowed, public: publicSpace(raw) && (raw.joinType ?? 0) === 0,
    ...(raw.configuration?.module?.ranking?.enabled === false ? { levelsEnabled: false } : {}),
    cover: pictures(raw.promotionalMediaList, raw.launchPage?.mediaList, raw.mediaList)[0]?.url,
    ...(details && allowed ? { home: communityHome(raw) } : {}),
    ...(details ? { description: allowed ? compact(raw.content, 15000) : '', created: isoTime(raw.createdTime),
      link: /^[a-zA-Z0-9_-]{1,100}$/.test(raw.endpoint || '') ? 'https://altamino.top/c/' + raw.endpoint : undefined } : {}),
  };
}

export function postCard(raw, community) {
  if (!raw || raw.needHidden || raw.hidden || raw.isBlocked || raw.isBlocking || (raw.status ?? 0) !== 0 ||
      (raw.ndcId != null && raw.ndcId !== community.ndcId)) return null;
  const id = raw.blogId || raw.itemId;
  if (typeof id !== 'string' || !idPattern.test(id)) return null;
  const title = compact(raw.title || raw.label || raw.refObject?.label, 500);
  const content = compact(raw.content, 80000);
  const images = pictures(raw.extensions?.style?.coverMediaList, raw.mediaList);
  const options = list(raw.polloptList).filter(o => o && idPattern.test(o.polloptId || '') && !o.status).slice(0, 50)
    .map(o => ({ id: o.polloptId, title: compact(o.title, 280), votes: count(o.votesCount), selected: Boolean(o.votedValue), icon: pictures(o.mediaList)[0]?.url }));
  if (!title && !content && !images.length && !options.length) return null;
  return {
    id, type: raw.refObjectType === 2 || raw.itemId ? 2 : count(raw.type), title, content, images,
    community: { ndcId: community.ndcId, name: community.name, icon: community.icon, joined: community.joined, public: community.public, joinType: community.joinType },
    author: person(raw.author, community), date: isoTime(raw.createdTime), votes: count(raw.votesCount), vote: Math.sign(count(raw.votedValue)),
    comments: Math.max(0, count(raw.commentsCount)), featured: raw.extensions?.featuredType === 1,
    ...(raw.extensions?.featuredType === 2 ? { pinned: true } : {}),
    ...(options.length ? { poll: { options, end: isoTime(raw.endTime) } } : {}),
  };
}

export function commentCard(raw, preview = true, community) {
  if (!raw || raw.needHidden || raw.status || !idPattern.test(raw.commentId || '')) return null;
  return {
    id: raw.commentId, content: compact(raw.content, 15000), author: person(raw.author, community),
    date: isoTime(raw.createdTime), images: pictures(raw.mediaList), votes: count(raw.votesSum),
    replies: count(raw.subcommentsCount),
    preview: preview ? list(raw.subcommentsPreview).slice(0, 1).map(c => commentCard(c, false, community)).filter(Boolean) : [],
  };
}

export function requiredText(value, max, label, allowEmpty = false) {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim()) || value.length > max) {
    throw new ServiceError(label + ' inválido. Limite de ' + max + ' caracteres.', 400);
  }
  return value.trim();
}
export function positiveId(value) {
  if (!['string', 'number'].includes(typeof value) || !/^[1-9][0-9]{0,9}$/.test(String(value))) throw new ServiceError('Comunidade inválida.', 400);
  return Number(value);
}

export function rankPosts(posts, order, now = Date.now()) {
  const date = p => Date.parse(p.date) || 0;
  function rank(p) {
    if (order === 'new') return date(p);
    if (order === 'top') return p.votes;
    const hours = Math.max(0, (now - date(p)) / 3600000);
    const activity = 1 + Math.max(-0.9, p.votes + p.comments * 0.72);
    const media = p.images.length && p.title.length > 3 ? 1.55 : 1;
    return (activity * media) / Math.pow(5 + hours, 1.1);
  }
  const unique = new Map(posts.map(p => [p.community.ndcId + '/' + p.id, p]));
  const ordered = [...unique.values()].sort((a, b) => rank(b) - rank(a) || date(b) - date(a));
  if (order !== 'hot') return ordered;
  // Keep conversations from a single large community from monopolising the page.
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1].community.ndcId;
    if (ordered[i].community.ndcId !== previous) continue;
    const next = ordered.slice(i, i + 5).findIndex(p => p.community.ndcId !== previous);
    if (next > 0) ordered.splice(i, 0, ordered.splice(i + next, 1)[0]);
  }
  return ordered;
}
