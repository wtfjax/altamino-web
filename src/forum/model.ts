import type { Chat, Community, Profile } from '../types';

export type Language = keyof typeof languages;
export const languages = { pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês', ru: 'Russo', ar: 'Árabe', 'zh-Hans': 'Chinês' };
export type CommunityTab = {
  key: string; label: string; kind: string; start?: boolean; ref?: string; url?: string;
};
export type HomeSettings = {
  tabs: CommunityTab[]; layout: number; members: boolean; highlights: boolean; posts: boolean; canBlog: boolean; tint?: string;
  chats: boolean; levels: { level: number; rep: number; title: string }[] | null;
};
export type Space = Community & {
  appearanceVersion?: string; home?: HomeSettings;
  membersCount: number; language: string; tagline: string; cover?: string;
  open: boolean; public: boolean; joined: boolean; joinType: number; description?: string; created?: string; link?: string;
};
export type Reference = Pick<Space, 'ndcId' | 'name' | 'icon' | 'joined' | 'public' | 'joinType'>;
export type ProfileAppearance = {
  covers?: Picture[]; background?: string; color?: string; bio?: string; since?: string; handle?: string;
  titles?: { title: string; color?: string | number }[]; verified?: boolean;
  following?: number; followers?: number; visits?: number;
};
export type Person = {
  spaceName?: string; appearance?: ProfileAppearance;
  uid?: string; ndcId?: number;
  nickname: string; icon?: string; frame?: { icon?: string; name?: string; preview?: string };
  level?: number; rank?: string; rep?: number; floor?: number; next?: number;
};
export type ShopTarget = { space?: Pick<Space, 'ndcId' | 'name' | 'icon'> & { joined?: boolean }; chat?: Pick<Chat, 'threadId' | 'title'>;
  page?: 'frames' | 'bubbles' | 'wallet'; collection?: boolean };
export type Picture = { url: string; key: string };
export type Poll = { end: string | null; options: { id: string; title: string; votes: number; selected: boolean; icon?: string }[] };
export type Post = {
  id: string; type: number; title: string; content: string; images: Picture[]; community: Reference; author: Person;
  date: string | null; votes: number; vote: number; comments: number; featured: boolean; pinned?: boolean; poll?: Poll;
};
export type Comment = {
  id: string; author: Person; content: string; replies: number; preview: Comment[]; images: Picture[];
  date: string | null; votes: number;
};
export type Directory = { communities: Space[]; total: number; cursor: string | null };
export type Feed = { posts: Post[]; group: number; groups: number; more: boolean; next: number; partial: boolean; sources: string[] };
export type Detail = { post: Post; community: Space };
export type Activity = Partial<Pick<Post, 'comments' | 'vote' | 'votes' | 'poll'>>;
export type Sort = 'hot' | 'top' | 'new';
export type ChatTarget = { ndcId: number; chat?: Chat };
export type Auth = { profile: Profile; csrf: string };
export const pageKey = (p: Post) => p.community.ndcId + '/' + p.id;
export const postHash = (p: Post) => '#post/' + pageKey(p);
export const spaceHash = (id: number) => '#c/' + id;
export const searchHash = (term: string) => '#buscar?q=' + encodeURIComponent(term.trim());
export const count = (v: number) => (v || 0).toLocaleString('pt-BR');
export const people = (v = 0) => count(v) + (v === 1 ? ' membro' : ' membros');
export function navigate(to: string) {
  if (to === location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
  else location.hash = to;
}

export function readPreference(key: string, initial: string) {
  try { return localStorage.getItem('aa.web.' + key) ?? initial; }
  catch { return initial; }
}
export function preference(key: string, value: string) {
  try { localStorage.setItem('aa.web.' + key, value); return true; }
  catch { return false; }
}
export function readSaved() {
  try {
    const data = JSON.parse(readPreference('saved', '[]'));
    return Array.isArray(data) ? data.filter((s): s is string => typeof s === 'string' && /^[1-9]\d{0,9}\/[\w-]{1,100}$/.test(s)).slice(0, 500) : [];
  } catch { return []; }
}
export function mediaFile(file: File) {
  if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024 || file.size === 0)
    throw new Error('Escolha uma imagem JPG, PNG, GIF ou WebP de até 8 MB.');
}
export const describe = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível carregar os dados.';

export interface ForumActions {
  communityId?: number;
  profile: Profile | null;
  joined: Space[];
  language: Language;
  pending: number[];
  saved: string[];
  compact: boolean;
  isMember: (c: Reference) => boolean;
  login: (action?: 'chat' | 'create' | 'mine') => void;
  join: (c: Reference) => void;
  chat: (target?: ChatTarget) => void;
  shop: (target?: ShopTarget) => void;
  visualRevision: number;
  create: (ndcId?: number) => void;
  share: (p: Post) => void;
  save: (p: Post) => void;
  refresh: () => void;
  updated: (p: Post, change: Activity) => void;
  postState: (p: Post) => Post;
  setCompact: (compact: boolean) => void;
  notice: (s: string) => void;
  failed: (e: unknown) => void;
}
