import { canSignIn, direct, extension } from '../runtime';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Bookmark, Check, ChevronDown, ChevronRight, CircleHelp, CircleUserRound, Compass, Ellipsis,
  Gamepad2, Globe2, Headphones, Home, Info, Layers3, LogOut, Menu, MessageCircle, Moon, Music2, Palette, PawPrint, Plus,
  Search, ShieldCheck, Sparkles, Sun, Swords, TrendingUp, UsersRound, Wallet, X } from 'lucide-react';
import { languages, type Language, navigate, searchHash, spaceHash } from './model';
import { Avatar, Mark, useDismiss, useForum } from './shared';

import { Store } from '../BrandIcons';

export type InfoPage = 'about' | 'privacy' | 'profile' | 'calls';
const topics = [
  ['Anime e mangá', 'Anime', Sparkles], ['Jogos', 'Jogos', Gamepad2], ['RPG', 'RPG', Swords],
  ['Arte', 'Arte', Palette], ['K-pop', 'K-pop', Music2], ['Furry', 'Furry', PawPrint],
] as const;

export function Footer({ info }: { info: (page: InfoPage) => void }) {
  return <footer className="aa-foot">
    <button onClick={() => info('about')}>Sobre</button>
    <button onClick={() => info('privacy')}>Privacidade</button>
    <a href="https://altamino.top/" target="_blank" rel="noopener noreferrer">AltAmino <ArrowUpRight size={12}/></a>
    <span>AltAmino Web · Cliente independente</span>
  </footer>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const [open, toggle] = useState(true);
  return <section className="aa-nav-section">
    <button className="aa-group-toggle" aria-expanded={open} onClick={() => toggle(!open)}>{title}<ChevronDown size={16}/></button>
    {open && children}
  </section>;
}

export function Sidebar({ route, term, info, close }: {
  route: string; term?: string; info: (page: InfoPage) => void; close?: () => void;
}) {
  const { profile, joined, login, chat, create, shop } = useForum();
  const [list, expand] = useState(false);
  return <nav className="aa-nav" aria-label="Menu principal" onClick={e => {
    if (close && (e.target as Element).closest('a,button:not(.aa-group-toggle,.aa-expand)')) close();
  }}>
    {close && <div className="aa-drawer-top"><Mark/><button className="aa-icon" aria-label="Fechar menu" onClick={close}><X size={20}/></button></div>}
    <div className="aa-nav-primary">
      <a href="#inicio" aria-current={route === 'inicio' ? 'page' : undefined}><Home/><span>Início</span></a>
      <a href="#popular" aria-current={route === 'popular' ? 'page' : undefined}><TrendingUp/><span>Popular</span></a>
      <a href="#explorar" aria-current={route === 'explorar' ? 'page' : undefined}><Compass/><span>Explorar</span></a>
      <button onClick={() => chat()}><MessageCircle/><span>Chats</span></button>
      {direct && <button onClick={() => info('calls')}><Headphones/><span>Chamadas no PC</span></button>}
      <button onClick={() => shop()}><Store/><span>Loja</span></button>
      <a href="#salvos" aria-current={route === 'salvos' ? 'page' : undefined}><Bookmark/><span>Salvos</span></a>
      <button className="aa-drawer-create" onClick={() => create()}><Plus/><span>Criar publicação</span></button>
    </div>
    {profile && <Group title="Minhas comunidades">
      <a href="#minhas" aria-current={route === 'minhas' ? 'page' : undefined}><Layers3/><span>Meu feed</span></a>
      {joined.slice(0, list ? joined.length : 6).map(c =>
        <a href={spaceHash(c.ndcId)} key={c.ndcId} title={c.name} aria-current={route === 'c/' + c.ndcId ? 'page' : undefined}>
          <Avatar name={c.name} src={c.icon} size={24}/><span dir="auto">{c.name}</span>
        </a>)}
      {joined.length > 6 && <button className="aa-expand" onClick={() => expand(!list)}>{list ? 'Mostrar menos' : 'Mostrar todas'}</button>}
    </Group>}
    <Group title="Assuntos">
      {topics.map(([name, q, Icon]) => <a href={searchHash(q)} key={q} aria-current={term === q ? 'page' : undefined}><Icon/><span>{name}</span></a>)}
    </Group>
    <Group title="Recursos">
      <button onClick={() => info('about')}><Info/><span>Sobre o AltAmino</span></button>
      <button onClick={() => info('privacy')}><ShieldCheck/><span>Privacidade</span></button>
      {!profile && <button className="aa-drawer-login" onClick={() => login()}><CircleUserRound/><span>{canSignIn ? 'Entrar na conta' : 'Usar minha conta'}</span></button>}
    </Group>
  </nav>;
}

function SearchBox({ term }: { term?: string }) {
  const [q, change] = useState(term || '');
  const [active, toggle] = useState(false);
  const [mobile, setMobile] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function dismiss() { toggle(false); setMobile(false); }
  const ref = useDismiss(active || mobile, dismiss);
  useEffect(() => { change(term || ''); dismiss(); }, [term]);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return;
      e.preventDefault(); setMobile(true); requestAnimationFrame(() => input.current?.focus());
    };
    document.addEventListener('keydown', focus);
    return () => document.removeEventListener('keydown', focus);
  }, []);
  function submit() {
    const query = q.trim();
    dismiss(); input.current?.blur();
    navigate(query ? searchHash(query) : '#explorar');
  }
  return <div className={'aa-search-box' + (mobile ? ' aa-search-open' : '')} ref={ref}>
    <button className="aa-icon aa-open-search" aria-label="Abrir busca" onClick={() => {
      setMobile(true); requestAnimationFrame(() => input.current?.focus());
    }}><Search size={21}/></button>
    <form className="aa-search" role="search" onSubmit={e => { e.preventDefault(); submit(); }}>
      <button type="button" className="aa-back-search" aria-label="Fechar busca" onClick={dismiss}><ArrowLeft size={20}/></button>
      <button type="submit" className="aa-submit-search" aria-label="Buscar"><Search size={20}/></button>
      <input type="search" autoComplete="off" name="q" ref={input} aria-label="Buscar no AltAmino" maxLength={100}
        placeholder="Buscar no AltAmino" value={q} onFocus={() => toggle(true)} onClick={() => toggle(true)} onChange={e => { change(e.target.value); toggle(true); }}/>
      {q ? <button type="button" className="aa-clear" aria-label="Limpar busca" onClick={() => { change(''); input.current?.focus(); }}><X size={17}/></button> : <kbd>/</kbd>}
    </form>
    {active && <div className="aa-dropdown aa-suggestions" onClick={e => { if ((e.target as Element).closest('a')) dismiss(); }}>
      {q.trim() ? <button onClick={submit}><Search size={17}/><span>Buscar “{q.trim()}”</span></button> : <>
        <small>Explorar por assunto</small>
        {topics.slice(0, 4).map(([name, term, Icon]) => <a href={searchHash(term)} key={term}><Icon size={17}/>{name}</a>)}
      </>}
      <a href="#explorar"><Compass size={17}/>Explorar comunidades</a>
    </div>}
  </div>;
}

export function Topbar({ term, light, theme, changeLanguage, info, logout, toggle, opened, boot, community }: {
  term?: string; light: boolean; theme: () => void; changeLanguage: (lang: Language) => void;
  info: (page: InfoPage) => void; logout: () => void; toggle: () => void; opened: boolean; boot: boolean; community?: number;
}) {
  const { profile, language, login, chat, create, joined, shop } = useForum();
  const [open, setOpen] = useState(false);
  const [choose, langs] = useState(false);
  function close() { setOpen(false); langs(false); }
  const menu = useDismiss(open, close);
  return <header className="aa-topbar">
    <div className="aa-top-start">
      <button className="aa-icon aa-hamburger" aria-expanded={opened} aria-label="Menu de navegação" onClick={toggle}><Menu size={22}/></button>
      <Mark/>
    </div>
    <SearchBox term={term}/>
    <div className="aa-top-end">
      {extension && <button className="aa-icon" title="Extensão de chamadas" aria-label="Extensão de chamadas" onClick={() => info('calls')}><Headphones size={20}/></button>}
      <button className="aa-icon aa-open-chat" aria-label="Abrir chats" title="Chats" onClick={() => chat()}><MessageCircle size={22}/></button>
      <button className="aa-pill aa-create" aria-label="Criar publicação" onClick={() => create(joined.some(c => c.ndcId === community) ? community : undefined)}>
        <Plus size={20}/><span>Criar</span></button>
      {!profile && <button className="aa-pill aa-primary aa-enter" disabled={boot} onClick={() => login()}>{canSignIn ? 'Entrar' : 'Usar conta'}</button>}
      <div ref={menu} className="aa-account">
        <button className="aa-icon" aria-label={profile ? 'Menu da conta' : 'Mais opções'} aria-expanded={open} onClick={() => open ? close() : setOpen(true)}>
          {profile ? <Avatar name={profile.nickname} src={profile.icon} size={36}/> : <Ellipsis size={23}/>}
        </button>
        {open && <div className="aa-dropdown aa-account-menu" onClick={e => {
          if (!(e.target as Element).closest('.aa-language') && (e.target as Element).closest('button,a')) close();
        }}>
          {choose ? <>
            <button className="aa-language" onClick={() => langs(false)}><ArrowLeft size={18}/>Idioma das comunidades</button>
            <hr/>
            {Object.entries(languages).map(([key, label]) => <button key={key} onClick={() => changeLanguage(key as Language)}>
              {label}{language === key && <Check size={17} className="aa-to-end"/>}
            </button>)}</> : <>
            {profile && <><button onClick={() => info('profile')}><Avatar name={profile.nickname} src={profile.icon} size={34}/><span>{profile.nickname}<small>Meu perfil</small></span></button>
              <a href="#minhas"><UsersRound size={18}/>Minhas comunidades</a>
              <button onClick={() => shop({ page: 'wallet' })}><Wallet size={18}/>Minha carteira</button><hr/></>}
            <button onClick={() => shop()}><Store size={18}/>Loja do AltAmino</button>
            <button onClick={theme}>{light ? <Moon size={18}/> : <Sun size={18}/>}{light ? 'Usar tema escuro' : 'Usar tema claro'}</button>
            <button className="aa-language" onClick={() => langs(true)}><Globe2 size={18}/>{languages[language]}<ChevronRight className="aa-to-end" size={16}/></button>
            <hr/><button onClick={() => info('about')}><CircleHelp size={18}/>Sobre o AltAmino Web</button>
            <button onClick={() => info('privacy')}><ShieldCheck size={18}/>Privacidade</button>
            {profile && <><hr/><button onClick={logout}><LogOut size={18}/>Sair da conta</button></>}
          </>}
        </div>}
      </div>
    </div>
  </header>;
}
