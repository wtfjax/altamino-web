import { canSignIn } from '../runtime';
import { useState } from 'react';
import { BookOpen, ChevronRight, ExternalLink, Folder, Image as ImageIcon, ListTree, LockKeyhole,
  MessageCircle, Newspaper, ShieldCheck, Trophy } from 'lucide-react';
import { type CommunityTab, type Person, type Picture, type Post, type Space, count, pageKey } from './model';
import { Avatar, Dialog, Empty, Failure, JoinButton, Loading, More, useForum, usePages, useRemote } from './shared';
import { Gallery, RichText, shortText } from './Posts';
import { Batch, PublicChats, Stream } from './Feed';
import { Badge, MemberButton, Portrait } from './Members';
import { Highlights, type NextPage, type Collection, type Preview, Mosaic, Pins, Rail, deduplicate, sectionUrl, tabUrl } from './Highlights';

type View = { space: Space; url: string; revision: string };
type Block = { content: string; images: Picture[] };
function Guidelines({ space, url, revision }: View) {
  const result = useRemote<{ local: Block; official: Block; pins: Preview[]; partial: boolean }>(url, revision);
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  if (!result.data) return <Loading type="text"/>;
  const { local, official, pins, partial } = result.data;
  const localText = !!(local.content || local.images.length);
  const globalText = !!(official.content || official.images.length);
  return <div className="aa-rule-page">
    <h2 className="aa-community-heading"><ShieldCheck size={21}/>Diretrizes da comunidade</h2>
    {partial && <Failure message="Parte das diretrizes não carregou." retry={result.retry}/>}
    {pins.length > 0 && <Pins space={space} items={pins}/>}
    {localText && <article className="aa-rule-text"><RichText text={local.content} images={local.images}/></article>}
    {!localText && !pins.length && !partial && <p className="aa-hint">A comunidade ainda não publicou diretrizes próprias nesta aba.</p>}
    {globalText && <article className="aa-rule-text">
      <h2>Diretrizes do AltAmino</h2>
      <RichText text={official.content} images={official.images}/>
    </article>}
  </div>;
}

type Category = { id: string; icon?: string; title: string; description?: string; count: number; parent?: string; root: boolean; all: boolean; offset: number };
function Cards({ space, url, revision, empty }: View & { empty: string }) {
  const result = usePages<Collection>(url, revision);
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  if (!result.data) return <Loading type="community"/>;
  const items = deduplicate(result.pages.flatMap(page => page.items));
  return <>
    <Mosaic items={items} space={space} layout={1}/>
    {!items.length && <Empty title={empty}/>}
    {result.last?.more && <More error={result.failure} busy={result.busy} onClick={() => void result.more('start=' + result.last!.next)}>Ver mais</More>}
  </>;
}

function Categories({ space, url, revision, wiki }: View & { wiki: boolean }) {
  const result = usePages<NextPage & { categories: Category[] }>(url, revision);
  const [key, choose] = useState('');
  const [query, filter] = useState('');
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  if (!result.data) return <Loading type="list"/>;
  const categories = deduplicate(result.pages.flatMap((page, n) => page.categories.map(c => ({
    ...c, offset: n ? result.pages[n - 1].next : 0,
  }))));
  const selected = categories.find(x => x.id === key) || (wiki ? categories.find(x => x.root) || categories[0] : undefined);
  const browse = space.home!.tabs.find(t => t.kind === 'latest-posts' || t.kind === 'featured');
  const title = wiki ? 'Wiki' : 'Categorias de tópicos';
  const group = wiki ? [...categories].sort((a, b) => Number(b.root) - Number(a.root) || Number(b.all) - Number(a.all)) : categories;
  const visible = group.filter(c => c.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div className="aa-category-browser">
    <h2 className="aa-community-heading">{wiki ? <BookOpen size={20}/> : <ListTree size={20}/>}{title}</h2>
    {!categories.length && <Empty title={wiki ? 'Nenhuma wiki disponível' : 'Ainda não há categorias cadastradas'}>
      {browse && <a className="aa-pill" href={tabUrl(space, browse)}>Ver publicações</a>}
    </Empty>}
    {group.length > 10 && <input className="aa-category-filter" type="search" placeholder="Filtrar categorias" value={query} onChange={e => filter(e.target.value)} aria-label="Filtrar categorias"/>}
    {group.length > 0 && <div className="aa-category-choices">
      {visible.map(row => <button key={row.id} type="button" aria-pressed={selected?.id === row.id} onClick={() => choose(row.id)}>
        {row.icon ? <Avatar src={row.icon} name={row.title} size={30}/> : row.root || row.all ? <BookOpen size={20}/> : <Folder size={20}/>}
        <span><b dir="auto">{row.title}</b>{!!row.description && <small>{shortText(row.description).slice(0, 80)}</small>}</span>
        <em>{count(row.count)}</em>
      </button>)}
      {!visible.length && <p className="aa-hint">Nenhuma categoria com esse nome.</p>}
    </div>}
    {result.last?.more && <More error={result.failure} busy={result.busy}
      onClick={() => void result.more('categoryStart=' + result.last!.next)}>Mais categorias</More>}
    {selected && <div className="aa-category-grid" key={selected.id}>
      <h3 dir="auto">{selected.title}</h3>
      <Cards url={url + '?category=' + selected.id + '&categoryStart=' + selected.offset} space={space} revision={revision}
        empty="Nenhuma publicação nesta categoria."/>
    </div>}
  </div>;
}

function Ranking({ url, revision }: View) {
  const [mode, choose] = useState('1');
  const result = usePages<NextPage & { people: (Person & { position: number; score: number })[] }>(url + '?period=' + mode, revision);
  const labels = ['Hoje', 'Esta semana', 'Reputação', 'Check-ins'];
  const list = result.pages.flatMap(p => p.people);
  return <section className="aa-ranking">
    <h2 className="aa-community-heading"><Trophy size={20}/>Ranking</h2>
    <Rail label="Períodos" current={mode} className="aa-chip-rail">{labels.map((label, i) =>
      <button key={i} className="aa-pill" aria-pressed={mode === String(i + 1)} onClick={() => choose(String(i + 1))}>{label}</button>)}
    </Rail>
    {result.error ? <Failure message={result.error} retry={result.retry}/> : result.loading ? <Loading type="list"/>
      : !list.length && <Empty title="Nenhum membro neste ranking"/>}
    {list.map(row => <div className="aa-rank-row" key={row.position}><b>{row.position}</b>
      <MemberButton person={row}><Portrait person={row} size={42}/><span dir="auto">{row.nickname}</span><Badge person={row}/></MemberButton>
      <small>{count(row.score)}{mode === '3' ? ' REP' : mode === '4' ? (row.score === 1 ? ' dia' : ' dias') : ' min'}</small>
    </div>)}
    {result.last?.more && <More error={result.failure} busy={result.busy} onClick={() => void result.more('start=' + result.last!.next)}>Ver mais</More>}
  </section>;
}

type SharedPhoto = Picture & { title: string; author: Person };
function SharedImages({ url, revision }: View) {
  const [folder, choose] = useState('');
  const [selected, show] = useState<SharedPhoto>();
  const folders = usePages<NextPage & { folders: { id: string; title: string; count: number }[] }>(url + '?view=folders', revision);
  const list = folders.pages.flatMap(p => p.folders);
  const result = usePages<NextPage & { images: SharedPhoto[] }>(url + (folder ? '?folder=' + folder : ''), revision);
  const images = [...new Map(result.pages.flatMap(p => p.images).map(p => [p.key, p])).values()];
  return <section className="aa-shared">
    <h2 className="aa-community-heading"><ImageIcon size={20}/>Pasta compartilhada</h2>
    {folders.error && <Failure message={folders.error} retry={folders.retry}/>}
    {list.length > 0 && <Rail label="Álbuns" className="aa-chip-rail" current={folder || 'all'}>
      <button className="aa-pill" aria-pressed={!folder} onClick={() => choose('')}>Todas as fotos</button>
      {list.map(item => <button className="aa-pill" key={item.id} aria-pressed={item.id === folder} onClick={() => choose(item.id)}>
        <Folder size={15}/>{item.title} · {count(item.count)}
      </button>)}
      {folders.last?.more && <More busy={folders.busy} error={folders.failure} onClick={() => void folders.more('start=' + folders.last!.next)}>Mais álbuns</More>}
    </Rail>}
    {result.error ? <Failure message={result.error} retry={result.retry}/> : result.loading ? <Loading type="community"/>
      : !images.length ? <Empty title="Nenhuma imagem disponível"/> : <div className="aa-shared-photos">
        {images.map(p => <button key={p.key} title={p.title || p.author.nickname} onClick={() => show(p)}>
          <img src={p.url} referrerPolicy="no-referrer" loading="lazy" alt={p.title || 'Foto de ' + p.author.nickname}/>
        </button>)}
      </div>}
    {result.last?.more && <More error={result.failure} busy={result.busy} onClick={() => void result.more('start=' + result.last!.next)}>Mais fotos</More>}
    {selected && <Dialog label="Foto da comunidade" close={() => show(undefined)} className="aa-photo-dialog">
      <h2 dir="auto">{selected.title || selected.author.nickname}</h2>
      <Gallery images={[selected]} inline/>
      {!!selected.title && <div dir="auto">{selected.author.nickname}</div>}
    </Dialog>}
  </section>;
}
function SelectedFeed({ url, revision }: View) {
  const result = usePages<NextPage & { posts: Post[] }>(url, revision);
  const posts = [...new Map(result.pages.flatMap(p => p.posts).map(p => [pageKey(p), p])).values()];
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  if (result.loading) return <Loading/>;
  return <Batch posts={posts} more={result.last?.more} failure={result.failure} busy={result.busy}
    empty={<Empty title={result.last?.more ? 'Nenhum resultado entre as publicações recentes' : 'Nenhuma publicação nesta seção'} icon={<Newspaper size={28}/>}/>}
    moreText={posts.length ? 'Mais publicações' : 'Buscar em publicações anteriores'}
    next={() => void result.more('start=' + result.last!.next)}/>;
}

export function Restricted({ space, chats = false }: { space: Space; chats?: boolean }) {
  const { profile, login } = useForum();
  return <Empty title={chats ? 'Chats para membros' : 'Conteúdo para membros'} icon={<LockKeyhole size={32}/>}>
    <p>{!space.open ? 'O acesso depende da aprovação da equipe.' : 'Participe da comunidade para abrir esta seção.'}</p>
    {!profile ? <button className="aa-pill aa-primary" onClick={() => login()}>{canSignIn ? 'Entrar na conta' : 'Como usar minha conta'}</button> : <JoinButton space={space}/>}
  </Empty>;
}

export function CommunityView({ space, tab, revision }: { space: Space; tab: CommunityTab; revision: string }) {
  const { isMember, chat } = useForum();
  const view = { space, revision, url: sectionUrl(space, tab) };
  const inChat = ['chat-thread', 'public-chats', 'my-chats'].includes(tab.kind);
  if (!space.open || !isMember(space) && (inChat || tab.kind === 'following-feed')) return <Restricted space={space} chats={inChat}/>;
  switch (tab.kind) {
    case 'featured': return <Highlights {...view}/>;
    case 'guidelines': return <Guidelines {...view}/>;
    case 'latest-posts': return <Stream ndcId={space.ndcId} revision={revision}/>;
    case 'catalog': case 'blog-categories': return <Categories {...view} wiki={tab.kind === 'catalog'}/>;
    case 'blog-category': return <Cards {...view} empty="Nenhuma publicação nesta categoria."/>;
    case 'chat-thread': case 'public-chats': return <PublicChats space={space} source={tab.kind === 'chat-thread' ? view.url : undefined}/>;
    case 'my-chats': return <Empty title={tab.label} icon={<MessageCircle size={29}/>}>
      <button className="aa-pill aa-primary" onClick={() => chat({ ndcId: space.ndcId })}>Minhas conversas em {space.name}</button></Empty>;
    case 'shared-folder': return <SharedImages {...view}/>;
    case 'leaderboards': return <Ranking {...view}/>;
    case 'following-feed': case 'image-posts': case 'polls': case 'blogs': case 'questions': case 'quizzes':
      return <SelectedFeed {...view}/>;
    case 'link': return <Empty title={tab.label} icon={<ExternalLink size={27}/>}>
      {tab.url && <><p>Este link da comunidade abre em {new URL(tab.url).hostname}.</p>
        <a href={tab.url} className="aa-pill aa-primary" target="_blank" rel="noreferrer noopener nofollow ugc">Abrir site<ExternalLink size={15}/></a></>}
    </Empty>;
    case 'blog': case 'item': return <a className="aa-pill" href={'#post/' + space.ndcId + '/' + tab.ref}>{tab.label}<ChevronRight size={17}/></a>;
    default: return <Empty title="Esta página está disponível no aplicativo."/>;
  }
}
