import { useArt } from '../useArt';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Store } from '../BrandIcons';
import { Info, Plus, Search, X } from 'lucide-react';
import { Levels } from './Members';
import { type CommunityTab, type Space, people, spaceHash } from './model';
import { Avatar, Dialog, Empty, Failure, JoinButton, Loading, useForum, useRemote } from './shared';
import { AboutSpace, Cover, Stream } from './Feed';
import { RichText } from './Posts';
import { Rail, tabUrl } from './Highlights';
import { CommunityView, Restricted } from './CommunityViews';

type Art = { images: Partial<Record<'background' | 'header' | 'logo' | 'banner', string>>; color?: string };
type CommunityStyle = CSSProperties & Record<'--space-color' | '--space-brand' | '--space-tint' | '--space-link', string>;

// Keep the exact community color for the artwork. Derive two readable shades
// for white button text and for foreground controls on dark backgrounds.
function palette(color: string, tint: string): CommunityStyle {
  const rgb = tint.slice(1).match(/../g)!.map(v => parseInt(v, 16));
  function shade(light: number, target: number) {
    for (let step = 0; step <= 20; step++) {
      const channels = rgb.map(v => Math.round(v + (light - v) * step / 20));
      const luminance = channels.reduce((sum, v, i) => {
        const c = v / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
      }, 0);
      if (light ? luminance >= target : luminance <= target) return 'rgb(' + channels.join(',') + ')';
    }
    return tint;
  }
  return { '--space-color': color, '--space-brand': shade(0, .168), '--space-tint': tint, '--space-link': shade(255, .46) };
}

function CommunityBanner({ space, art, onSearch }: { space: Space; art?: Art; onSearch: () => void }) {
  const [missing, hide] = useState<string[]>([]);
  const valid = (url?: string) => url && !missing.includes(url) ? url : '';
  const header = valid(useArt(art?.images.header));
  const banner = valid(useArt(art?.images.banner));
  const background = valid(useArt(art?.images.background));
  const logo = useArt(space.icon ? undefined : art?.images.logo);
  const [portrait, setPortrait] = useState('');
  const [info, show] = useState(false);
  return <>
    <div className="aa-community-bg" aria-hidden="true">
      {background && <img src={background} alt="" onError={() => hide(a => [...a, background])}/>}
    </div>
    <div className="aa-banner">
      {header || banner ? <div className={'aa-cover aa-community-art' + (header && portrait === header && !banner ? ' aa-tall-art' : '')}>
        {header && <img src={header} fetchPriority="high" alt=""
          onLoad={e => { const img = e.currentTarget; setPortrait(img.naturalHeight > img.naturalWidth ? header : ''); }}
          onError={() => hide(a => [...a, header])}/>}
        {banner && <img src={banner} className="aa-community-mark" fetchPriority="high" alt="" onError={() => hide(a => [...a, banner])}/>}
      </div> : <Cover space={space} eager/>}
    </div>
    <div className="aa-space-title">
      <Avatar name={space.name} src={space.icon || logo} size={86}/>
      <div className="aa-community-name"><h1 dir="auto">{space.name}</h1>
        <div className="aa-community-meta">
          <button className="aa-space-info" onClick={() => show(true)} title="Sobre a comunidade">
            {people(space.membersCount)}<span>·</span><Info size={15}/>Sobre</button>
          {space.open && <Levels space={space}/>}
        </div>
      </div>
      <CommunityActions space={space} onSearch={onSearch}/>
    </div>
    {info && <Dialog label="Sobre a comunidade" close={() => show(false)} className="aa-about-dialog">
      <h2 dir="auto">{space.name}</h2>
      <p>{people(space.membersCount)} · {space.joinType === 0 ? 'Pública' : space.joinType === 1 ? 'Acesso por aprovação' : 'Somente por convite'}</p>
      <RichText text={space.description || space.tagline}/>
    </Dialog>}
  </>;
}

function CommunityActions({ space, onSearch }: { space: Space; onSearch: () => void }) {
  const { create, isMember, shop } = useForum();
  return <div className="aa-space-buttons">
    {space.open && <button className="aa-icon aa-space-search" aria-label="Buscar nesta comunidade" title="Buscar nesta comunidade"
      onClick={onSearch}><Search size={20}/></button>}
    {space.open && <button className="aa-pill aa-space-shop" onClick={() => shop({ space })} title="Loja da comunidade">
      <Store size={17}/><span>Loja</span></button>}
    {space.open && space.home?.canBlog && isMember(space) &&
      <button className="aa-pill aa-primary" onClick={() => create(space.ndcId)}><Plus size={19}/>Criar</button>}
    <JoinButton space={space} showJoined/>
  </div>;
}
const legacy: CommunityTab[] = [
  { key: 'post-latest-feed', label: 'Feed de recentes', kind: 'latest-posts' },
  { key: 'chat-public-chats', label: 'Chats públicos', kind: 'public-chats' },
];

function CommunityBody({ space, tabKey, revision, aside }: { space: Space; tabKey?: string; revision: string; aside: ReactNode }) {
  const art = useRemote<Art>(space.appearanceVersion ? '/spaces/' + space.ndcId + '/theme?v=' + space.appearanceVersion : null);
  const tabs = space.home?.tabs ?? legacy;
  const tab = tabs.find(t => t.key === tabKey) || tabs.find(t => t.start) || tabs[0];
  const color = space.themePack?.themeColor || art.data?.color || '#2b31cc';
  const [search, searching] = useState(false);
  const [term, change] = useState('');
  const [query, submit] = useState('');
  const input = useRef<HTMLInputElement>(null);
  function closeSearch() { change(''); submit(''); searching(false); }
  useEffect(closeSearch, [tabKey]);
  useEffect(() => { if (search) input.current?.focus(); }, [search]);
  useEffect(() => {
    document.title = (tab?.label ? tab.label + ' · ' : '') + space.name + ' | AltAmino';
  }, [space.name, tab?.label, tabKey]);
  return <div className="aa-community" style={palette(color, space.home?.tint || color)}>
    <header className="aa-community-top">
      <CommunityBanner space={space} art={art.data} onSearch={() => search ? closeSearch() : searching(true)}/>
      {search && <form className="aa-space-form" onSubmit={e => { e.preventDefault(); submit(term.trim()); }} role="search">
        <Search size={18}/><input ref={input} type="search" value={term} aria-label="Título da publicação"
          maxLength={100} placeholder={'Buscar títulos em ' + space.name} onChange={e => { change(e.target.value); if (!e.target.value.trim()) submit(''); }}
          onKeyDown={e => { if (e.key === 'Escape') closeSearch(); }}/>
        <button className="aa-pill aa-primary" disabled={!term.trim()}>Buscar</button>
        <button type="button" className="aa-icon" aria-label="Fechar busca" onClick={closeSearch}><X size={18}/></button>
      </form>}
      {!!tabs.length && space.open && <nav aria-label="Seções da comunidade">
        <Rail label="Abas" current={tab.key} className="aa-space-nav">
          {tabs.map(item => <a dir="auto" key={item.key} aria-current={tab === item && !query ? 'page' : undefined}
            href={tabUrl(space, item)} onClick={closeSearch}>{item.label}</a>)}
        </Rail>
      </nav>}
    </header>
    <div className="aa-columns">
      <div className="aa-center">
        {query ? <><h2 className="aa-community-heading">Resultados para “{query}”</h2><Stream ndcId={space.ndcId} q={query} revision={revision}/></>
          : !space.open ? <Restricted space={space}/> : tab ? <CommunityView space={space} tab={tab} key={tab.key} revision={revision}/>
          : <Empty title="Esta comunidade ainda não tem seções públicas"/>}
      </div>
      <aside className="aa-right"><AboutSpace c={space}/>{aside}</aside>
    </div>
  </div>;
}

export function SpacePage({ id, tabKey, revision, aside }: { id: number; tabKey?: string; revision: string; aside: ReactNode }) {
  const result = useRemote<{ community: Space }>('/spaces/' + id, revision);
  if (result.loading) return <Loading type="community"/>;
  if (!result.data) return <><Failure message={result.error || 'Comunidade indisponível.'} retry={result.retry}/>
    <a className="aa-pill" href="#explorar">Explorar comunidades</a></>;
  return <CommunityBody key={spaceHash(id)} space={result.data.community} tabKey={tabKey} revision={revision} aside={aside}/>;
}
