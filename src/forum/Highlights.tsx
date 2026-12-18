import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Clock3, FileText, Pin, Sparkles, UsersRound } from 'lucide-react';
import { type CommunityTab, type Person, type Space, spaceHash } from './model';
import { Ago, Failure, Loading, More, useForum, usePages } from './shared';
import { Badge, MemberButton, Portrait } from './Members';
import { shortText } from './Posts';
import { PublicChats, Stream } from './Feed';

export type NextPage = { next: number; more: boolean };
export type Preview = { id: string; type: number; title: string; content: string; cover?: string;
  pinned: boolean; author: Person; date: string | null; comments: number; votes: number };
export type Collection = NextPage & { items: Preview[] };

export function sectionUrl(space: Space, tab: CommunityTab) {
  return '/spaces/' + space.ndcId + '/sections/' + encodeURIComponent(tab.key);
}
export function tabUrl(space: Space, tab: CommunityTab) {
  return spaceHash(space.ndcId) + '?aba=' + encodeURIComponent(tab.key);
}
export function deduplicate<T extends { id: string }>(data: T[]) {
  return [...new Map(data.map(row => [row.id, row])).values()];
}
export function Rail({ label, children, current, className = '' }: {
  label: string; children: ReactNode; current?: string; className?: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [left, showLeft] = useState(false);
  const [right, showRight] = useState(false);
  function check() {
    const el = rail.current;
    if (el) {
      showLeft(el.scrollLeft > 2);
      showRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    }
  }
  function move(dir: number) {
    const el = rail.current;
    if (el) el.scrollBy({ left: dir * Math.max(130, el.clientWidth * .72), behavior: 'smooth' });
  }
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    const selected = el.querySelector<HTMLElement>('[aria-current=page],[aria-pressed=true]');
    if (selected && current) {
      const bounds = el.getBoundingClientRect();
      const rect = selected.getBoundingClientRect();
      if (rect.left < bounds.left + 26 || rect.right > bounds.right - 26)
        el.scrollLeft += rect.left + rect.width / 2 - bounds.left - bounds.width / 2;
    }
    const observer = new ResizeObserver(check);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    check(); return () => observer.disconnect();
  }, [current]);
  return <div className={'aa-rail ' + className + (left ? ' aa-can-prev' : '') + (right ? ' aa-can-next' : '')}>
    {left && <button className="aa-icon aa-rail-prev" aria-label={label + ' anteriores'} onClick={() => move(-1)}><ChevronLeft size={19}/></button>}
    <div className="aa-rail-view" ref={rail} onScroll={check}><div className="aa-rail-items">{children}</div></div>
    {right && <button className="aa-icon aa-rail-next" aria-label={label + ' seguintes'} onClick={() => move(1)}><ChevronRight size={19}/></button>}
  </div>;
}

export function previewTitle(p: Preview) {
  return shortText(p.title) || p.title || shortText(p.content).slice(0, 112) || (p.type === 2 ? 'Wiki' : 'Publicação');
}

export function Pins({ space, items }: { space: Space; items: Preview[] }) {
  if (!items.length) return null;
  return <section className="aa-pins" aria-label="Publicações fixadas">
    {items.map(p => <a key={p.id} className="aa-pin-row" title={previewTitle(p)}
        href={'#post/' + space.ndcId + '/' + p.id}>
      <span className="aa-pin-mark" title="Fixado"><Pin size={16} fill="currentColor"/></span>
      <bdi>{previewTitle(p)}</bdi><ChevronRight size={17}/>
    </a>)}
  </section>;
}

export function PreviewCard({ space, item: p, hero = false, priority = false }: {
  space: Space; item: Preview; hero?: boolean; priority?: boolean;
}) {
  const [failed, mark] = useState(false);
  const cover = p.cover && !failed;
  const title = previewTitle(p);
  return <a href={'#post/' + space.ndcId + '/' + p.id} className={'aa-feature-card' + (hero ? ' aa-hero-post' : '') + (!cover ? ' aa-text-cover' : '')}
    title={title} aria-label={title}>
    <div className="aa-feature-art">
      {cover ? <img src={p.cover} alt="" referrerPolicy="no-referrer" loading={priority ? 'eager' : 'lazy'}
        fetchPriority={hero ? 'high' : 'auto'} decoding="async" onError={() => mark(true)}/> :
        <span className="aa-no-cover"><FileText size={32}/>{p.title && <span>{shortText(p.content).slice(0, 155)}</span>}</span>}
    </div>
    {p.type === 2 && <span className="aa-wiki-tag"><BookOpen size={13}/>Wiki</span>}
    <div className="aa-feature-caption">
      <h3 dir="auto">{title}</h3>
      <div><Portrait size={hero ? 26 : 21} person={p.author}/>
        <span dir="auto">{p.author.nickname}</span><Badge person={p.author}/>{hero && p.date && <><span>·</span><Ago date={p.date}/></>}</div>
    </div>
  </a>;
}
export function Mosaic({ space, items, layout = 1, first = false }: {
  space: Space; items: Preview[]; layout?: number; first?: boolean;
}) {
  if (!items.length) return null;
  const lead = first && (layout === 3 || items.length === 1 && layout === 1);
  return <div className={'aa-mosaic aa-layout-' + layout + (items.length % 2 !== Number(lead) ? ' aa-unpaired' : '')}>
    {items.map((p, i) => <PreviewCard key={p.id} space={space} item={p} hero={!i && lead} priority={first && i < 3}/>)}
  </div>;
}

function Members({ url, revision, featured = false }: { url: string; revision: string; featured?: boolean }) {
  const people = usePages<NextPage & { people: Person[] }>(url + '?view=' + (featured ? 'featured-members' : 'members'), revision);
  if (featured && (people.loading || people.error)) return null;
  if (people.error) return <Failure message={people.error} retry={people.retry}/>;
  const members = people.pages.flatMap(page => page.people);
  if (!members.length && !people.loading) return null;
  return <section className="aa-welcome">
    <h2><UsersRound size={20}/>{featured ? 'Membros em destaque' : 'Boas-vindas a novos membros'}</h2>
    {people.loading ? <Loading type="text"/> :
      <Rail label="Membros" className="aa-member-rail">
        {members.map((p, i) => <MemberButton key={i} person={p} className="aa-arrival">
          <span className="aa-arrival-face"><Portrait size={52} person={p}/><Badge person={p}/></span><bdi>{p.nickname}</bdi>
        </MemberButton>)}
        {people.last?.more && people.pages.length < 5 && <More busy={people.busy} error={people.failure}
          onClick={() => void people.more('start=' + people.last!.next)}>Ver mais</More>}
      </Rail>}
  </section>;
}

function Archive({ space, exclude, url, revision }: {
  space: Space; exclude: Set<string>; url: string; revision: string;
}) {
  const archive = usePages<Collection>(url + '?view=archive', revision);
  const [maximum, show] = useState(4);
  const items = deduplicate(archive.pages.flatMap(p => p.items).filter(p => !exclude.has(p.id)));
  if (archive.loading) return <Loading type="text"/>;
  if (archive.error) return <Failure message={archive.error} retry={archive.retry}/>;
  if (!items.length && !archive.last?.more) return null;
  return <section className="aa-old-features">
    <h2 className="aa-community-heading"><Sparkles size={19}/>Mais posts destacados</h2>
    <Mosaic space={space} items={items.slice(0, maximum)} layout={2}/>
    {(maximum < items.length || archive.last?.more) && <More busy={archive.busy} error={archive.failure}
      onClick={() => {
        if (maximum >= items.length && archive.last?.more) void archive.more('start=' + archive.last.next);
        show(n => n + 8);
      }}>Ver mais destaques</More>}
  </section>;
}

export function Highlights({ space, url, revision }: { space: Space; url: string; revision: string }) {
  const { isMember } = useForum();
  const home = space.home!;
  const result = usePages<Collection>(url, revision);
  const items = deduplicate(result.pages.flatMap(p => p.items));
  const pins = items.filter(p => p.pinned);
  const posts = items.filter(p => !p.pinned);
  const latest = home.tabs.find(t => t.kind === 'latest-posts');
  const split = home.layout === 3 ? 3 : home.layout === 6 ? 6 : posts.length === 3 ? 3 : 4;
  const [expanded, show] = useState(false);
  if (result.loading) return <Loading/>;
  return <div className="aa-highlights">
    {result.error && <Failure message={result.error} retry={result.retry}/>}
    <Pins space={space} items={pins}/>
    <Mosaic space={space} layout={home.layout} items={posts.slice(0, split)} first/>
    {home.members && <Members url={url} revision={revision}/>}
    <Mosaic space={space} layout={home.layout} items={posts.slice(split, expanded ? undefined : split + 10)}/>
    {home.chats && isMember(space) && <PublicChats space={space} source={url + '?view=chats'} featured/>}
    {home.members && <Members url={url} revision={revision} featured/>}
    {(result.last?.more || !expanded && posts.length > split + 10) && <More busy={result.busy} error={result.failure}
      onClick={() => {
        if (expanded || posts.length <= split + 10) void result.more('start=' + result.last!.next);
        show(true);
      }}>Ver todos os destaques atuais</More>}
    {home.highlights && !result.last?.more && (expanded || posts.length <= split + 10) &&
      <Archive space={space} exclude={new Set(items.map(p => p.id))} url={url} revision={revision}/>}
    {home.posts && <section className="aa-recent-in-featured">
      <div className="aa-feature-split"><h2 className="aa-community-heading"><Clock3 size={19}/>Recentes</h2>
        {latest && <a className="aa-link" href={tabUrl(space, latest)}>Ver feed<ChevronRight size={16}/></a>}</div>
      <Stream ndcId={space.ndcId} revision={revision} simple/>
    </section>}
    {!home.posts && !home.members && !items.length && !result.error && <p className="aa-hint">Sem destaques nesta comunidade.</p>}
  </div>;
}
