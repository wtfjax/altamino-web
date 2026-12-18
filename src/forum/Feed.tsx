import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Bookmark, ChevronLeft, ChevronRight, Clock3, Compass, Flame, LayoutList,
  List, MessageCircle, MessagesSquare, RefreshCw, TrendingUp, UsersRound, LockKeyhole, MessageSquareText, Globe2, EyeOff, Undo2 } from 'lucide-react';
import type { Chat } from '../types';
import { api } from '../api';
import { nextBatch } from './paging.js';
import { type Feed as FeedResponse, type Detail, type Directory, type Post, type Space, type Sort, count, describe,
  pageKey, people, spaceHash } from './model';
import { Avatar, Dialog, Empty, Failure, GoAll, JoinButton, Loading, More, Spinner, useForum, usePages, useRemote } from './shared';
import { PostCard, RichText, shortText } from './Posts';

export function Cover({ space, eager = false }: { space: Space; eager?: boolean }) {
  const [failed, setFailed] = useState('');
  const img = space.cover && space.cover !== failed ? space.cover : space.icon;
  return <span className="aa-cover" style={{ background: space.themePack?.themeColor || 'var(--official)' }}>
    {img && img !== failed && <img src={img} referrerPolicy="no-referrer" alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(img)}/>}
  </span>;
}

export function Spotlight({ directory }: { directory?: Directory }) {
  const track = useRef<HTMLDivElement>(null);
  const [left, toggleLeft] = useState(false);
  const [right, toggleRight] = useState(true);
  // Only give a featured slot to a community that is still present in today's directory.
  const spotlight = new Map([139, 561, 350, 13].map((id, index) => [id, index]));
  const spaces = directory?.communities.filter(c => c.cover)
    .sort((a, b) => (spotlight.get(a.ndcId) ?? 4) - (spotlight.get(b.ndcId) ?? 4)).slice(0, 12);
  function arrows() {
    const el = track.current;
    if (!el) return;
    toggleLeft(el.scrollLeft > 4);
    toggleRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    el.scrollLeft = 0;
    const resize = new ResizeObserver(arrows);
    resize.observe(el);
    return () => resize.disconnect();
  }, [directory]);
  function advance(by: number) {
    const el = track.current;
    if (el) el.scrollBy({ left: by * Math.min(el.clientWidth, (el.children[0]?.clientWidth + 14) * 3), behavior: 'smooth' });
  }
  if (spaces && !spaces.length) return null;
  return <section className="aa-spotlight" aria-label="Comunidades em destaque">
    <div className="aa-track" ref={track} onScroll={arrows}>
      {spaces ? spaces.map((c, i) => <a key={c.ndcId} href={spaceHash(c.ndcId)} className="aa-spot-card">
        <Cover space={c} eager={i < 4}/>
        <span className="aa-spot-caption"><b dir="auto">{c.name}</b>
          <span><Avatar name={c.name} src={c.icon} size={24}/>{people(c.membersCount)}</span>
        </span>
      </a>) : [0, 1, 2, 3].map(i => <div className="aa-spot-card aa-placeholder" key={i}/>)}
    </div>
    {left && <button className="aa-card-scroll prev" aria-label="Comunidades anteriores" onClick={() => advance(-1)}><ChevronLeft size={22}/></button>}
    {spaces && right && <button className="aa-card-scroll next" aria-label="Próximas comunidades" onClick={() => advance(1)}><ChevronRight size={22}/></button>}
  </section>;
}

export function Popular({ directory, error, retry }: { directory?: Directory; error?: string; retry: () => void }) {
  // Sort the service's candidates by their actual member counts.
  const sorted = directory && [...directory.communities].sort((a, b) => b.membersCount - a.membersCount).slice(0, 7);
  if (error) return <Failure message={error} retry={retry}/>;
  if (sorted && !sorted.length) return null;
  return <section className="aa-aside-box aa-popular">
    <h2>Comunidades populares</h2>
    <div>{sorted ? sorted.map(c => <div className="aa-pop-row" key={c.ndcId}>
      <a href={spaceHash(c.ndcId)} title={c.name}><Avatar name={c.name} src={c.icon} size={39}/>
        <span><b dir="auto">{c.name}</b><small>{people(c.membersCount)}</small></span>
      </a>
      <JoinButton space={c} mini/>
    </div>) : <Loading type="list"/>}</div>
    <GoAll/>
  </section>;
}

export function AboutSpace({ c }: { c: Space }) {
  const { chat, isMember, join, profile, login } = useForum();
  const [expanded, open] = useState(false);
  const text = c.description || c.tagline;
  return <section className="aa-aside-box aa-about">
    <h2>Sobre a comunidade</h2>
    {text && <><p dir="auto">{shortText(text) || text.slice(0, 240)}</p>
      {text.length > 220 && <button className="aa-link" onClick={() => open(true)}>Ler descrição completa</button>}</>}
    <span><UsersRound size={18}/>{people(c.membersCount)}</span>
    {c.created && <span><Clock3 size={18}/>Criada em {new Date(c.created).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
    <span>{c.joinType === 0 ? <Globe2 size={18}/> : <LockKeyhole size={18}/>}{c.joinType === 0 ? 'Pública' : c.joinType === 1 ? 'Acesso por aprovação' : 'Somente por convite'}</span>
    <button className="aa-pill aa-block" onClick={() => !profile ? login() : isMember(c) ? chat({ ndcId: c.ndcId }) : join(c)}><MessagesSquare size={17}/>Minhas conversas</button>
    {expanded && <Dialog label="Sobre a comunidade" close={() => open(false)} className="aa-about-dialog">
      <h2>{c.name}</h2><RichText text={text}/></Dialog>}
  </section>;
}

function FeedTools({ sort, setSort, reload, loading }: { sort: Sort; setSort: (s: Sort) => void; reload: () => void; loading?: boolean }) {
  const { compact, setCompact } = useForum();
  return <div className="aa-sort" aria-label="Organizar publicações">
    <div className="aa-sort-group">
      {([['hot', 'Em alta', Flame], ['new', 'Recentes', Clock3], ['top', 'Mais curtidos', TrendingUp]] as const).map(([key, name, Icon]) =>
        <button key={key} type="button" onClick={() => setSort(key)} aria-pressed={sort === key}><Icon size={17}/>{name}</button>)}
    </div>
    <div className="aa-sort-group aa-sort-end">
      <button className="aa-refresh" aria-label="Atualizar publicações" title="Atualizar publicações" disabled={loading} onClick={reload}><RefreshCw size={17} className={loading ? 'spin' : ''}/></button>
      <button title={compact ? 'Exibir cartões' : 'Exibir lista compacta'} aria-label={compact ? 'Exibir cartões' : 'Exibir lista compacta'} onClick={() => setCompact(!compact)}>
        {compact ? <List size={19}/> : <LayoutList size={19}/>}
      </button>
    </div>
  </div>;
}

export function Batch({ posts, more, busy, failure, next, empty, moreText }: {
  posts: Post[]; more?: boolean; busy?: boolean; failure?: string; next: () => void; empty?: ReactNode; moreText?: string;
}) {
  const [visible, show] = useState(10);
  const [hidden, hide] = useState<string[]>([]);
  const render = posts.slice(0, visible);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || visible >= posts.length || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(rows => { if (rows[0].isIntersecting) show(n => n + 10); }, { rootMargin: '500px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, posts.length]);
  return <>
    {!posts.length && empty}
    {render.map((post, i) => {
      const key = pageKey(post);
      return hidden.includes(key) ? <div className="aa-hidden" key={key}><EyeOff size={18}/>Post oculto
        <button className="aa-link" onClick={() => hide(items => items.filter(k => k !== key))}><Undo2 size={15}/>Desfazer</button>
      </div> : <PostCard key={key} value={post} priority={i === 0} hide={() => hide(old => [...old, key])}/>;
    })}
    <div ref={sentinel}/>
    {visible < posts.length ? <More onClick={() => show(visible + 10)}>Mostrar mais</More>
      : more ? <More busy={busy} error={failure} onClick={() => { show(visible + 10); next(); }}>{moreText || 'Carregar mais posts'}</More> : null}
  </>;
}

export function Stream({ source = 'trending', ndcId, q = '', revision, simple = false }: {
  source?: 'trending' | 'popular' | 'joined'; ndcId?: number; q?: string; revision: string; simple?: boolean;
}) {
  const { language, joined } = useForum();
  const [sort, change] = useState<Sort>(source === 'popular' ? 'top' : ndcId ? 'new' : 'hot');
  const [refresh, update] = useState(0);
  const args = new URLSearchParams({ source, sort, language });
  if (ndcId) args.set('ndcId', String(ndcId));
  if (q) args.set('q', q);
  if (refresh) args.set('refresh', '1');
  const key = '/feed?' + args;
  const result = usePages<FeedResponse>(key, revision + '/' + refresh);
  const posts = [...new Map(result.pages.flatMap(p => p.posts).map(p => [pageKey(p), p])).values()];
  const next = nextBatch(result.pages);
  const moreSources = next?.start === 0;
  const searched = new Set(result.pages.flatMap(p => p.sources)).size;
  return <div className="aa-stream">
    {!simple && <FeedTools sort={sort} setSort={change} reload={() => update(n => n + 1)} loading={result.loading}/>}
    {result.loading && <Loading/>}
    {result.error && <Failure message={result.error} retry={result.retry}/>}
    {result.pages.some(p => p.partial) && <p className="aa-hint">Parte das comunidades ficou indisponível. <button className="aa-link" onClick={result.retry}>Atualizar</button></p>}
    {q && !ndcId && !!searched && <p className="aa-hint" role="status">Busca nos títulos de publicações de {count(searched)} {searched === 1 ? 'comunidade' : 'comunidades'} em alta.</p>}
    {result.data && <Batch key={key} posts={posts} more={!!next} busy={result.busy} failure={result.failure}
      moreText={q && moreSources ? 'Buscar em mais comunidades' : undefined}
      next={() => next && void result.more('start=' + next.start + '&group=' + next.group)}
      empty={<Empty title={q ? 'Nenhum post com esse título' : source === 'joined' && !joined.length ? 'Você ainda não participa de comunidades' : 'Ainda não há posts aqui'} icon={<MessageSquareText size={32}/>}>
        {q && <p>{moreSources ? 'Continue a busca nas próximas comunidades.' : 'Tente outra palavra ou parte do título.'}</p>}
        {source === 'joined' && <a className="aa-pill" href="#explorar">Explorar comunidades</a>}
      </Empty>}/>}
  </div>;
}

function Tiles({ spaces }: { spaces: Space[] }) {
  return <div className="aa-tiles">{spaces.map(c =>
    <article key={c.ndcId} className="aa-tile">
      <a href={spaceHash(c.ndcId)}><Cover space={c}/>
        <div className="aa-tile-info"><Avatar name={c.name} src={c.icon} size={50}/><h2 dir="auto">{c.name}</h2><span>{people(c.membersCount)}</span></div>
        {!!c.tagline && <p dir="auto">{shortText(c.tagline) || c.tagline}</p>}
      </a>
      <div className="aa-tile-footer"><a className="aa-link" href={spaceHash(c.ndcId)}>Visitar <ArrowRight size={15}/></a><JoinButton space={c}/></div>
    </article>)}</div>;
}

export function Explore({ term, revision }: { term?: string; revision: string }) {
  const { language, joined, profile, login } = useForum();
  const [kind, choose] = useState('trending');
  const [tab, select] = useState('communities');
  const url = '/discover?' + new URLSearchParams({ language, kind: kind === 'mine' ? 'trending' : kind, q: term || '' });
  const result = usePages<Directory>(url, revision);
  const spaces = kind === 'mine' ? joined :
    [...new Map(result.pages.flatMap(p => p.communities).map(c => [c.ndcId, c])).values()];
  const hasNext = kind !== 'mine' && !!result.last?.cursor && spaces.length < (result.data?.total ?? Infinity);
  return <section className="aa-explore">
    <div className="aa-title-row"><h1>{term ? <>Resultados para “<bdi>{term}</bdi>”</> : 'Explorar comunidades'}</h1>
      {!term && kind !== 'mine' && result.data && <small>{count(result.data.total)} comunidades</small>}</div>
    {term ? <div className="aa-tabs">
      <button aria-pressed={tab === 'communities'} onClick={() => select('communities')}>Comunidades {result.data ? ' (' + count(result.data.total) + ')' : ''}</button>
      <button aria-pressed={tab === 'posts'} onClick={() => select('posts')}>Publicações</button>
    </div> : <div className="aa-tabs">
      {[['trending', 'Em alta'], ['popular', 'Populares'], ['emerging', 'Em crescimento'], ['mine', 'Minhas']].map(([key, label]) =>
        <button key={key} aria-pressed={kind === key} onClick={() => key === 'mine' && !profile ? login() : choose(key)}>{label}</button>)}
    </div>}
    {tab === 'posts' ? <div className="aa-narrow"><Stream q={term} revision={revision}/></div>
      : kind !== 'mine' && result.error ? <Failure message={result.error} retry={result.retry}/>
      : kind !== 'mine' && result.loading ? <Loading type="community"/>
      : !spaces.length ? <Empty title={term ? 'Nenhuma comunidade encontrada' : kind === 'mine' ? 'Você ainda não participa de comunidades' : 'Nenhuma comunidade nesta seleção'} icon={<Compass size={36}/>}>
        <p>{term ? 'Tente outro nome ou mude o idioma no menu.' : 'Explore outras comunidades para encontrar a sua.'}</p>
        <a href="#explorar" className="aa-pill" onClick={() => choose('trending')}>Ver em alta</a></Empty>
      : <><Tiles spaces={spaces}/>{hasNext && <More busy={result.busy} error={result.failure} onClick={() => void result.more('cursor=' + encodeURIComponent(result.last.cursor!))}>Mais comunidades</More>}</>}
  </section>;
}

type PublicChat = Chat & { membershipStatus: number; live: boolean };
export function PublicChats({ space, source, featured = false }: { space: Space; source?: string; featured?: boolean }) {
  const { chat } = useForum();
  const url = '/spaces/' + space.ndcId + '/chats';
  const result = usePages<{ chats: PublicChat[]; more: boolean; next: number }>(source || url);
  const [selected, select] = useState<PublicChat>();
  const [busy, opening] = useState('');
  const [error, warn] = useState('');
  async function enter(row: PublicChat, confirmed = false) {
    if (busy) return;
    if (row.membershipStatus !== 1 && !confirmed) { select(row); warn(''); return; }
    opening(row.threadId); warn('');
    try {
      const data = await api<{ chat: Chat }>(url + '/' + encodeURIComponent(row.threadId) + '/open', { method: 'POST', body: { join: confirmed } });
      if (confirmed) result.retry();
      select(undefined); chat({ ndcId: space.ndcId, chat: data.chat });
    } catch (e) { warn(describe(e)); }
    finally { opening(''); }
  }
  if (result.loading) return featured ? null : <Loading type="list"/>;
  if (result.error) return featured ? null : <Failure message={result.error} retry={result.retry}/>;
  const rows = [...new Map(result.pages.flatMap(p => p.chats).map(c => [c.threadId, c])).values()];
  if (featured && !rows.length) return null;
  return <section className="aa-chat-results">
    {featured ? <h2 className="aa-community-heading"><MessageCircle size={19}/>Chats em destaque</h2> :
      <button className="aa-pill" onClick={() => chat({ ndcId: space.ndcId })}><MessageCircle size={17}/>Minhas conversas</button>}
    {!rows.length && <Empty title="Nenhum chat público disponível"/>}
    {error && !selected && <Failure message={error}/>}
    {rows.map(row => <button key={row.threadId} disabled={!!busy} className="aa-chat-row" onClick={() => void enter(row)}>
      <Avatar name={row.title || 'Chat'} src={row.icon} size={46}/>
      <span><b dir="auto">{row.title}</b><small>{people(row.membersCount)} {row.live && ' · Chamada ao vivo'}</small></span>
      {busy === row.threadId ? <Spinner/> : <b>{row.membershipStatus === 1 ? 'Abrir' : 'Entrar'}</b>}
    </button>)}
    {result.last?.more && <More busy={result.busy} error={result.failure} onClick={() => void result.more('start=' + result.last.next)}>Mais chats</More>}
    {selected && <Dialog label="Entrar no chat" close={() => select(undefined)} locked={!!busy}>
      <h2>Entrar no chat?</h2><p>Você vai participar de <strong>{selected.title}</strong>. O AltAmino pode avisar os outros membros da sua entrada.</p>
      {error && <Failure message={error}/>}<button className="aa-pill aa-primary aa-block" disabled={!!busy} onClick={() => void enter(selected, true)}>{!!busy && <Spinner/>}Entrar e abrir conversa</button>
    </Dialog>}
  </section>;
}

function SavedRow({ id, remove }: { id: string; remove: (id: string) => void }) {
  const result = useRemote<Detail>('/posts/' + id);
  if (result.loading) return <Loading type="text"/>;
  if (result.error || !result.data) return <div className="aa-missing"><p>{result.error || 'Post indisponível'}</p>
    <button className="aa-link" onClick={result.retry}>Tentar novamente</button>
    <button className="aa-link" onClick={() => remove(id)}>Remover dos salvos</button></div>;
  return <PostCard value={result.data.post}/>;
}
export function Saved({ remove }: { remove: (id: string) => void }) {
  const { saved } = useForum();
  const [amount, more] = useState(6);
  return <>
    <div className="aa-title-row"><h1>Salvos</h1><small>{count(saved.length)}</small></div>
    <p className="aa-hint">Seus links salvos ficam neste navegador.</p>
    {!saved.length && <Empty title="Nenhuma publicação salva" icon={<Bookmark size={34}/>}>
      <p>Use o marcador nos posts que quiser ler depois.</p><a className="aa-pill" href="#inicio">Ir para o início</a></Empty>}
    {saved.slice(0, amount).map(id => <SavedRow key={id} id={id} remove={remove}/>)}
    {saved.length > amount && <More onClick={() => more(amount + 6)}>Mostrar mais</More>}
  </>;
}
