import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowUp, CheckCircle2, Headphones, MessageCircle, X } from 'lucide-react';
import { direct, canSignIn, extension } from './runtime';
import CallsGuide from './forum/CallsGuide';
import { api, ApiError, setCsrf } from './api';
import { clearVisualCache } from './NativePresentation';
import type { Profile } from './types';
import { type Activity, type Auth, type ChatTarget, type Directory, type ForumActions, type Language, type Post, type Reference, type Space,
  describe, languages, navigate, pageKey, preference, readPreference, readSaved } from './forum/model';
import { Dialog, Empty, Failure, ForumContext, Loading, Spinner, useRemote } from './forum/shared';
import { Explore, Popular, Saved, Spotlight, Stream } from './forum/Feed';
import { SpacePage } from './forum/Community';
import { Composer, Info, Join, Login, Share } from './forum/Dialogs';
import { Reader } from './forum/Posts';
import { Footer, type InfoPage, Sidebar, Topbar } from './forum/Nav';
import type { ShopTarget } from './forum/model';

const ChatWorkspace = lazy(() => import('./App'));
const Shop = lazy(() => import('./forum/Shop'));
const postRoute = /^post\/([1-9]\d{0,9}\/[\w-]{1,100})$/;
const spaceRoute = /^c\/([1-9]\d{0,9})$/;
function parse(hash: string) {
  const [path, params] = hash.replace(/^#/, '').split('?');
  const search = new URLSearchParams(params);
  return {
    page: path || 'inicio', community: Number(spaceRoute.exec(path)?.[1]) || undefined,
    term: path === 'buscar' ? search.get('q')?.trim().slice(0, 100) : undefined,
    tab: search.get('aba') || undefined,
    post: postRoute.exec(path)?.[1], jump: search.get('comentarios') === '1',
  };
}

// Opening a post or the chat keeps the feed and its scroll position mounted.
function useLocation() {
  const [hash, setHash] = useState(location.hash);
  const previous = useRef('');
  const [base, setBase] = useState(() => {
    const first = parse(location.hash);
    return first.post || first.page === 'chats' ? '#inicio' : location.hash;
  });
  useEffect(() => {
    function change(event: HashChangeEvent) {
      const next = parse(location.hash);
      const from = new URL(event.oldURL).hash;
      const was = parse(from);
      const overlay = next.post || next.page === 'chats';
      if (overlay) {
        if (!was.post && was.page !== 'chats') previous.current = from || '#inicio';
      } else {
        if (!was.post && was.page !== 'chats' || (previous.current && previous.current !== (location.hash || '#inicio'))) {
          window.scrollTo(0, 0);
        }
        previous.current = '';
        setBase(location.hash);
      }
      setHash(location.hash);
    }
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  function close() {
    if (previous.current) history.back();
    else {
      history.replaceState(null, '', base || '#inicio');
      setHash(base);
    }
  }
  return { ...parse(base), overlay: parse(hash), base, close };
}

function BackToTop() {
  const [show, toggle] = useState(false);
  useEffect(() => {
    const update = () => toggle(window.scrollY > 1000);
    window.addEventListener('scroll', update, { passive: true });
    update(); return () => window.removeEventListener('scroll', update);
  }, []);
  return show ? <button className="aa-icon aa-up" title="Voltar ao topo" aria-label="Voltar ao topo"
    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><ArrowUp size={19}/></button> : null;
}

function Notice({ message, dismiss }: { message: string; dismiss: () => void }) {
  const [layer, attach] = useState<Element>(document.body);
  useLayoutEffect(() => {
    const update = () => {
      const dialogs = document.querySelectorAll('dialog[open]');
      attach(dialogs.item(dialogs.length - 1) || document.body);
    };
    const observer = new MutationObserver(update);
    update();
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => observer.disconnect();
  }, []);
  return createPortal(<div className="aa-toast" role="status"><CheckCircle2 size={18}/><span>{message}</span>
    <button aria-label="Fechar aviso" className="aa-icon" onClick={dismiss}><X size={16}/></button></div>, layer);
}

type LoginFor = 'chat' | 'mine' | 'create' | 'account' | 'welcome';
type Modal = { page: InfoPage } | { page: 'share'; post: Post } | { page: 'join'; space: Reference } | { page: 'create'; id?: number }
  | { page: 'shop'; target: ShopTarget };

export default function Forum() {
  const route = useLocation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const sessionChannel = useRef<BroadcastChannel | null>(null);
  const currentSession = useRef('');
  const [checking, check] = useState(true);
  const [loginFor, askLogin] = useState<LoginFor>();
  const [modal, present] = useState<Modal>();
  const [toast, alert] = useState('');
  const [light, setLight] = useState(() => readPreference('theme', 'dark') === 'light');
  const [compact, setCompact] = useState(() => readPreference('compact', '0') === '1');
  const [language, setLanguage] = useState<Language>(() => {
    const key = readPreference('language', 'pt');
    return Object.hasOwn(languages, key) ? key as Language : 'pt';
  });
  const [collapsed, collapse] = useState(false);
  const [drawer, openDrawer] = useState(false);
  const [narrow, mobile] = useState(() => window.matchMedia('(max-width: 1040px)').matches);
  const [saved, saveKeys] = useState(readSaved);
  const [pending, setPending] = useState<number[]>([]);
  const [epoch, refresh] = useState(0);
  const [visualRevision, refreshVisuals] = useState(0);
  const [session, identity] = useState(0);
  const [edits, revise] = useState<Map<string, Activity>>(() => new Map());
  const [target, setTarget] = useState<ChatTarget>();
  const [started, mountChat] = useState(false);
  const [inCall, call] = useState(false);
  const [signingOut, signOut] = useState(false);
  const revision = session + '.' + epoch;
  const inChat = route.overlay.page === 'chats' && !!profile;
  const member = useRemote<{ communities: Space[] }>(profile ? '/communities' : null, revision);
  const joined = member.data?.communities || [];
  const home = route.page === 'inicio' || route.page === 'popular';
  const right = home || route.page === 'minhas' || route.page === 'salvos';
  const featured = useRemote<Directory>(home ? '/discover?kind=trending&language=' + language : null, revision);
  const popular = useRemote<Directory>(right ? '/discover?kind=popular&language=' + language : null, revision);
  const remove = useCallback(() => {
    currentSession.current = '';
    setCsrf(''); setProfile(null); present(undefined); askLogin(undefined); mountChat(false); setTarget(undefined);
    setPending([]); call(false); identity(i => i + 1); revise(new Map()); clearVisualCache();
  }, []);
  const expired = useCallback(() => {
    remove(); alert('Sua sessão expirou. Entre novamente para continuar.');
    sessionChannel.current?.postMessage('changed');
  }, [remove]);

  useEffect(() => {
    const controller = new AbortController();
    api<Auth | { profile: null }>('/viewer', { signal: controller.signal }).then(user => {
      if (controller.signal.aborted) return;
      if (user.profile && !currentSession.current) {
        currentSession.current = user.csrf; setCsrf(user.csrf); setProfile(user.profile);
      } else if (!user.profile && canSignIn && !currentSession.current) {
        // Only the first completed session check may invite a visitor. Changing
        // pages, returning to the tab and signing out must not reopen it.
        askLogin(current => current ?? 'welcome');
      }
      if (new URLSearchParams(location.search).has('chatLink')) navigate('#chats');
    }).catch(() => { if (!controller.signal.aborted) alert(direct ? 'Não foi possível iniciar a conexão direta. Atualize a página ou tente outro navegador.' : 'Não foi possível verificar a sessão. Confira o servidor local.'); })
      .finally(() => { if (!controller.signal.aborted) check(false); });
    window.addEventListener('aa-session-ended', expired);
    return () => { controller.abort(); window.removeEventListener('aa-session-ended', expired); };
  }, [expired]);
  useEffect(() => {
    // Only a notification crosses tabs. Each tab reads its current identity
    // from the same-origin server, never from web storage or message data.
    const channel = !direct && 'BroadcastChannel' in window ? new BroadcastChannel('aa.web.session') : null;
    sessionChannel.current = channel;
    let controller: AbortController | undefined;
    async function sync() {
      const before = currentSession.current;
      controller?.abort();
      const next = new AbortController();
      controller = next;
      try {
        const user = await api<Auth | { profile: null }>('/viewer', { signal: next.signal });
        if (next.signal.aborted || currentSession.current !== before) return;
        const token = user.profile ? user.csrf : '';
        if (token === before) return;
        remove();
        if (user.profile) {
          currentSession.current = user.csrf; setCsrf(user.csrf); setProfile(user.profile);
          alert('A conta foi atualizada em outra aba.');
        } else alert('A sessão foi encerrada. Entre novamente para continuar.');
      } catch { /* A network interruption alone does not invalidate the session. */ }
    }
    const resume = () => { if (!document.hidden) void sync(); };
    const savedChanged = (event: StorageEvent) => {
      if (event.key === 'aa.web.saved' || event.key === null) saveKeys(readSaved());
    };
    channel?.addEventListener('message', sync);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('storage', savedChanged);
    return () => {
      channel?.close(); sessionChannel.current = null; controller?.abort();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('storage', savedChanged);
    };
  }, [remove]);
  useEffect(() => {
    if (inChat) { mountChat(true); openDrawer(false); }
  }, [inChat]);
  useEffect(() => {
    const title = route.overlay.post ? 'Publicação' : route.overlay.page === 'chats' ? 'Chats' :
      route.term ? 'Busca por ' + route.term : ({ popular: 'Popular', explorar: 'Explorar comunidades', salvos: 'Salvos', minhas: 'Meu feed' } as Record<string, string>)[route.page];
    document.title = title ? title + ' | AltAmino' : 'AltAmino · Comunidades';
    openDrawer(false); present(undefined);
  }, [route.overlay.page, route.term]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => alert(''), 4600);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#ffffff' : '#101119');
  }, [light]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1040px)');
    const handle = () => { openDrawer(false); mobile(media.matches); };
    media.addEventListener('change', handle);
    return () => media.removeEventListener('change', handle);
  }, []);

  const theme = () => { setLight(!light); preference('theme', light ? 'dark' : 'light'); };
  const login: ForumActions['login'] = action => askLogin(action || 'account');
  function success(auth: Auth) {
    currentSession.current = auth.csrf;
    setCsrf(auth.csrf); setProfile(auth.profile); identity(i => i + 1); revise(new Map());
    sessionChannel.current?.postMessage('changed');
    askLogin(undefined); alert('Você entrou como ' + auth.profile.nickname + '.');
    if (loginFor === 'chat') navigate('#chats');
    if (loginFor === 'mine') navigate('#minhas');
    if (loginFor === 'create') present({ page: 'create', id: route.community });
  }
  async function logout() {
    if (signingOut) return;
    signOut(true);
    try {
      await api('/auth/logout', { method: 'POST', body: {} });
      remove(); alert('Você saiu da conta.');
      sessionChannel.current?.postMessage('changed');
      if (inChat || route.page === 'minhas') navigate('#inicio');
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) alert('Não foi possível sair da conta. Tente novamente.');
    } finally { signOut(false); }
  }
  function persist(keys: string[], message: string) {
    saveKeys(keys);
    alert(preference('saved', JSON.stringify(keys)) ? message : 'A alteração só vale até fechar esta aba. O navegador bloqueou o armazenamento.');
  }
  const removeSaved = (id: string) => persist(saved.filter(k => k !== id), 'Removido dos salvos.');
  const save = (post: Post) => {
    const key = pageKey(post);
    if (saved.includes(key)) return removeSaved(key);
    if (!post.community.public) return alert('Só é possível guardar links de posts públicos neste navegador.');
    if (saved.length >= 500) return alert('Você chegou ao limite de 500 salvos. Remova um link antes de salvar outro.');
    persist([key, ...saved], 'Post salvo neste navegador.');
  };
  function chat(next?: ChatTarget) {
    if (!profile) return login('chat');
    if (next) setTarget(next);
    navigate('#chats');
  }
  const join = (space: Reference) => {
    present({ page: 'join', space });
    if (!profile) login();
  };
  function complete(space: Reference, wait: boolean) {
    present(undefined);
    if (wait) { setPending(old => [...old, space.ndcId]); alert('Solicitação enviada para ' + space.name + '.'); }
    else { refresh(n => n + 1); alert('Você está participando de ' + space.name + '.'); }
  }
  const actions: ForumActions = {
    communityId: route.community, profile, joined, pending, language, compact, saved, login, join, chat, save,
    shop: (target = {}) => {
      const space = target.space ?? joined.find(c => c.ndcId === route.community) ?? (route.community ?
        { ndcId: route.community, name: 'Comunidade atual' } : undefined);
      present({ page: 'shop', target: { ...target, space } });
    },
    visualRevision,
    setCompact: value => { setCompact(value); preference('compact', value ? '1' : '0'); },
    create: id => profile ? present({ page: 'create', id }) : login('create'),
    share: post => present({ page: 'share', post }),
    notice: alert, failed: e => alert(describe(e)),
    isMember: c => !!profile && (c.joined || joined.some(x => x.ndcId === c.ndcId)),
    refresh: () => refresh(n => n + 1),
    postState: post => ({ ...post, ...edits.get(pageKey(post)) }),
    updated: (post, patch) => revise(previous => {
      const key = pageKey(post);
      return new Map(previous).set(key, { ...previous.get(key), ...patch });
    }),
  };
  const info = (page: InfoPage) => present({ page });
  const dismiss = () => present(undefined);
  const side = <Footer info={info}/>;
  const sidebar = { route: route.page, term: route.term, info };
  const pop = <aside className="aa-right"><Popular directory={popular.data} error={popular.error} retry={popular.retry}/>{side}</aside>;
  function primary() {
    if (route.community) return <SpacePage id={route.community} tabKey={route.tab} revision={revision} aside={side}/>;
    if (route.page === 'explorar' || route.page === 'buscar') return <Explore term={route.term} revision={revision}/>;
    if (!right) return <Empty title="Página não encontrada"><a className="aa-pill" href="#inicio">Voltar ao início</a></Empty>;
    return <>
      {home && !featured.error && <Spotlight directory={featured.data}/>}
      <div className="aa-columns">
        <div className="aa-center">
          {route.page === 'salvos' ? <Saved remove={removeSaved}/> : route.page === 'minhas' ?
            checking ? <Loading/> : !profile ? <Empty title="Seu feed de comunidades">
              <button className="aa-pill aa-primary" onClick={() => login('mine')}>{canSignIn ? 'Entrar na conta' : 'Como usar a conta'}</button>
            </Empty> : <><div className="aa-title-row"><h1>Meu feed</h1><a className="aa-link" href="#explorar">Explorar</a></div>
              {member.error && <Failure message={member.error} retry={member.retry}/>}
              <Stream source="joined" revision={revision}/></> :
            <Stream source={route.page === 'popular' ? 'popular' : 'trending'} revision={revision}/>}
        </div>
        {pop}
      </div>
    </>;
  }
  return <ForumContext.Provider value={actions}>
    <div className={'aa-root' + (collapsed ? ' aa-collapsed' : '')} inert={inChat}>
      <Topbar term={route.term} light={light} theme={theme} info={info} logout={() => void logout()}
        changeLanguage={key => { setLanguage(key); preference('language', key); }}
        toggle={() => narrow ? openDrawer(true) : collapse(!collapsed)}
        opened={narrow ? drawer : !collapsed} boot={checking} community={route.community}/>
      <div className="aa-side"><Sidebar {...sidebar}/></div>
      <main className="aa-content"><div className="aa-container" key={(route.community ? route.page : route.base) + '.' + session + '.' + language}>{primary()}</div></main>
      <BackToTop/>
      {inCall && !inChat && <button className="aa-pill aa-resume" onClick={() => chat()}><MessageCircle size={18}/>Voltar à chamada</button>}
    </div>
    {drawer && <Dialog label="Navegação" close={() => openDrawer(false)} className="aa-drawer"><Sidebar {...sidebar} close={() => openDrawer(false)}/></Dialog>}
    {route.overlay.post && <Reader key={route.overlay.post + session} id={route.overlay.post} jump={route.overlay.jump} revision={revision} close={route.close}/>}
    {route.overlay.page === 'chats' && !checking && !profile && !loginFor && !modal && <Dialog label="Chats" close={route.close}>
      <MessageCircle size={34}/><h2>Suas conversas</h2><p>{canSignIn ? 'Entre para acessar as conversas do AltAmino.' : 'A edição portátil permite trocar mensagens no PC.'} {extension && 'Você está na extensão de chamadas em teste.'}</p>
      <button className="aa-pill aa-primary aa-block" onClick={() => login('chat')}>{canSignIn ? 'Entrar na conta' : 'Como usar a conta'}</button>
      {direct && <button className="aa-pill aa-block" onClick={() => info('calls')}><Headphones size={17}/>Chamadas no PC</button>}
    </Dialog>}
    {profile && (started || inChat) && <section className="aa-chat" aria-label="Chats" hidden={!inChat}>
      <div className="aa-chat-top"><button className="aa-pill" onClick={route.close}><ArrowLeft size={17}/>Voltar ao feed</button>
        <strong>Chats</strong><div className="aa-chat-tools"><span>{inCall ? 'Chamada em andamento' : profile.nickname}</span>
          {direct && <button className="aa-icon" title="Chamadas no PC" aria-label="Chamadas no PC" onClick={() => info('calls')}><Headphones size={19}/></button>}
        </div></div>
      <Suspense fallback={<div className="aa-empty"><Spinner/>Carregando conversas…</div>}>
        <ChatWorkspace key={session} profile={profile} communities={joined} target={target} visible={inChat} light={light} onTheme={theme}
          onLogout={() => void logout()} onCallChange={call} />
      </Suspense>
    </section>}
    {modal?.page === 'join' && profile && <Join space={modal.space} close={dismiss} completed={complete}/>}
    {modal?.page === 'shop' && <Suspense fallback={<Dialog label="Loja" close={dismiss}><Loading type="text"/></Dialog>}>
      <Shop target={modal.target} close={dismiss} applied={() => { refreshVisuals(n => n + 1); refresh(n => n + 1); }}/>
    </Suspense>}
    {modal?.page === 'calls' && <CallsGuide close={dismiss}/>}
    {modal?.page === 'share' && <Share post={modal.post} close={dismiss}/>}
    {modal?.page === 'create' && profile && <Composer id={modal.id} close={dismiss} loading={member.loading} error={member.error} retry={member.retry}/>}
    {modal && (modal.page === 'about' || modal.page === 'privacy' || modal.page === 'profile') && <Info page={modal.page} close={dismiss}/>}
    {loginFor && !profile && <Login success={success} close={() => {
      askLogin(undefined);
      if (modal?.page === 'join') dismiss();
      if (loginFor === 'welcome' && route.overlay.page === 'chats') route.close();
    }}/>}
    {toast && <Notice message={toast} dismiss={() => alert('')}/>}
  </ForumContext.Provider>;
}
