import { artwork, canSignIn } from '../runtime';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, BadgeCheck, ChevronLeft, ChevronRight, Globe2, Images, Maximize2, MessageCircle, Sparkles } from 'lucide-react';
import { api } from '../api';
import { androidColor } from '../presentation.js';
import type { Chat, Profile } from '../types';
import { Badge, Portrait } from './Identity';
import { RichText, shortText } from './Content';
import { Ago, Dialog, Failure, More, Spinner, useForum, usePages } from './shared';
import { count, describe, navigate, spaceHash, type Person } from './model';

type Visit = { person: Person; canChat: boolean };
type Batch = { posts: { id: string; title: string; content: string; cover?: string; date: string | null; comments: number; votes: number }[]; more: boolean; next: number };

export function chatPerson(profile: Profile, ndcId: number, spaceName?: string): Person {
  const frame = profile.avatarFrame;
  return { nickname: profile.nickname, uid: profile.uid, ndcId, spaceName, icon: profile.icon,
    ...(ndcId ? { level: profile.level, rep: profile.reputation } : {}),
    frame: frame && { icon: frame.icon, name: frame.name, preview: frame.frameId && ndcId && /^[\w-]+$/.test(frame.frameId)
      ? '/api/shop/' + ndcId + '/frames/art/' + frame.frameId + '?start=0' : undefined },
    appearance: { bio: profile.content, titles: profile.extensions?.customTitles, verified: profile.isNicknameVerified } };
}

function ProfilePosts({ person, close }: { person: Person; close: () => void }) {
  const path = '/profiles/' + person.ndcId + '/' + person.uid;
  const result = usePages<Batch>(path + '/posts');
  const posts = [...new Map(result.pages.flatMap(p => p.posts).map(p => [p.id, p])).values()];
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  if (result.loading) return <Spinner/>;
  return <div className="aa-profile-publications">
    {posts.map(p => <a href={'#post/' + person.ndcId + '/' + p.id} key={p.id} onClick={close}>
      {p.cover && <img src={p.cover} loading="lazy" referrerPolicy="no-referrer" alt=""/>}
      <span><strong dir="auto">{shortText(p.title) || shortText(p.content) || 'Publicação'}</strong>
        <small><Ago date={p.date}/><span>♥ {count(Math.max(0, p.votes))}</span><MessageCircle size={12}/>{count(p.comments)}</small>
      </span>
    </a>)}
    {!posts.length && <p>Ainda não há publicações visíveis.</p>}
    {result.last?.more && <More busy={result.busy} error={result.failure} onClick={() => void result.more('start=' + result.last!.next)}>Ver mais</More>}
  </div>;
}

function ProfileChat({ person, close }: { person: Person; close: () => void }) {
  const { chat } = useForum();
  const [confirm, ask] = useState(false);
  const [error, warn] = useState('');
  const [busy, spin] = useState(false);
  async function open(invite: boolean) {
    if (busy) return;
    spin(true); warn('');
    try {
      const ndcId = person.ndcId ?? 0;
      const data = await api<{ chat?: Chat; needsInvitation?: boolean }>('/chats/direct', {
        method: 'POST', body: { ndcId, uid: person.uid, invite },
      });
      if (data.needsInvitation) return ask(true);
      if (data.chat) { close(); chat({ ndcId, chat: data.chat }); }
    } catch (err) { warn(describe(err)); ask(false); }
    finally { spin(false); }
  }
  return <>
    <button className="aa-pill aa-profile-contact" onClick={() => void open(false)} disabled={busy}>
      {busy ? <Spinner/> : <img src={artwork('/apk/user_profile_chat_icon.png')} width="21" height="21" alt=""/>}Conversar</button>
    {error && <Failure message={error}/>}
    {confirm && <Dialog label="Convidar para conversar" close={() => ask(false)} locked={busy}>
      <h2>Convidar para conversar?</h2>
      <p>Você vai enviar um convite de chat privado para <bdi>{person.nickname}</bdi> {person.ndcId ? 'em ' + person.spaceName : 'no AltAmino global'}.</p>
      <div className="aa-form-buttons">
        <button className="aa-pill" disabled={busy} onClick={() => ask(false)}>Cancelar</button>
        <button className="aa-pill aa-primary" disabled={busy} onClick={() => void open(true)}>{busy && <Spinner/>}Enviar convite</button>
      </div>
    </Dialog>}
  </>;
}

function ProfileBody({ person: p, close, visited, canChat, onVisit, busy, failure, own, back, chooseScope }: {
  person: Person; close: () => void; visited: boolean; canChat: boolean; onVisit: (id: number) => void;
  busy: boolean; failure: string; own: boolean; back?: () => void; chooseScope: boolean;
}) {
  const { profile, joined, login, shop } = useForum();
  const [section, select] = useState<'bio' | 'posts'>('bio');
  const [slide, change] = useState(0);
  const [zoom, expand] = useState(false);
  const [broken, omit] = useState<string[]>([]);
  const down = useRef<number | null>(null);
  const a = p.appearance || {};
  const images = [...new Set([...(a.covers || []).map(i => i.url), a.background].filter((s): s is string => !!s && !broken.includes(s)))];
  const cover = images.length ? images[slide % images.length] : undefined;
  const bg = a.background && !broken.includes(a.background) ? a.background : cover;
  const cycle = (n: number) => change(last => (last + n + images.length) % images.length);
  const stats = [[p.rep, 'Reputação'], [a.following, 'Seguindo'], [a.followers, 'Seguidores'],
    [visited ? a.visits : undefined, 'Visitas']].filter(([value]) => value !== undefined) as [number, string][];
  const local = !!p.ndcId;
  const space = p.spaceName || joined.find(c => c.ndcId === p.ndcId)?.name;
  const canVisit = !!p.uid && !own && (!visited || local);
  const showProgress = p.next !== undefined && p.floor !== undefined && p.rep !== undefined && p.next > p.rep && p.rep >= p.floor;
  function visit(id: number) { if (profile) onVisit(id); else { close(); login(); } }
  return <section className="aa-profile-canvas" style={{ '--profile-base': a.color || '#344477' } as CSSProperties}>
    {bg && <img className="aa-profile-wallpaper" alt="" src={bg} referrerPolicy="no-referrer" onError={() => omit(arr => [...arr, bg])}/>}
    <div className="aa-profile-scroll">
      <div className="aa-profile-topline">
        {back ? <button type="button" onClick={back}><ArrowLeft size={16}/>Comunidade</button> : own && chooseScope ?
          <select aria-label="Escolher perfil" value={p.ndcId || 0} disabled={busy} onChange={e => onVisit(Number(e.target.value))}>
            <option value="0">Meu perfil global</option>
            {joined.map(c => <option key={c.ndcId} value={c.ndcId}>{c.name}</option>)}
          </select> : local && space ? <a href={spaceHash(p.ndcId!)} onClick={close}>{space}</a>
          : <span>{local ? 'Perfil na comunidade' : 'Perfil global'}</span>}
      </div>
      <div className="aa-profile-hero"
        onTouchStart={e => { down.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          if (down.current === null || images.length < 2) return;
          const delta = e.changedTouches[0].clientX - down.current;
          down.current = null; if (Math.abs(delta) > 45) cycle(delta < 0 ? 1 : -1);
        }}>
        {cover && cover !== bg && <img src={cover} alt="" referrerPolicy="no-referrer" className="aa-profile-cover" onError={() => omit(arr => [...arr, cover])}/>}
        {cover && <button className="aa-profile-enlarge" onClick={() => expand(true)} aria-label="Ver capa inteira"><Maximize2 size={17}/></button>}
        {images.length > 1 && <>
          <button className="aa-profile-prev" onClick={() => cycle(-1)} aria-label="Capa anterior"><ChevronLeft/></button>
          <button className="aa-profile-next" onClick={() => cycle(1)} aria-label="Próxima capa"><ChevronRight/></button>
          <span className="aa-profile-index" aria-live="polite"><Images size={13}/>{slide % images.length + 1}/{images.length}</span>
        </>}
        <div className="aa-profile-face"><Portrait person={p} size={92}/>{p.level && <Badge person={p} large/>}</div>
        <h2 dir="auto">{p.nickname}{a.verified && <BadgeCheck size={20} aria-label="Verificado"/>}</h2>
        {a.handle && <span className="aa-profile-handle">ID do Amino · {a.handle}</span>}
        {!!p.level && <div className="aa-profile-level">Nível {p.level}{p.rank && <> · <bdi>{p.rank}</bdi></>}</div>}
        {!!a.titles?.length && <div className="aa-profile-titles">{a.titles.map((item, index) =>
          <span key={index} dir="auto" style={{ borderColor: androidColor(item.color) }}>{item.title}</span>)}</div>}
        {stats.length > 0 && <div className="aa-profile-stats">{stats.map(([amount, label]) =>
          <span key={label}><b>{count(amount)}</b>{label}</span>)}</div>}
        {showProgress && <div className="aa-profile-progress">
          <progress max={p.next! - p.floor!} value={p.rep! - p.floor!} aria-label="Progresso do nível"/>
          <small>{count(p.next! - p.rep!)} REP para o nível {p.level! + 1}</small>
        </div>}
      </div>
      <div className="aa-profile-tools">
        {busy ? <Spinner/> : <>
          {own && <button className="aa-pill" onClick={() => {
            close(); shop({ space: local ? { ndcId: p.ndcId!, name: space || 'Comunidade' } : undefined, page: 'frames', collection: true });
          }}><Sparkles size={16}/>Molduras</button>}
          {own && !local && <button className="aa-pill" onClick={() => { close(); navigate('#minhas'); }}>Minhas comunidades</button>}
          {canChat && <ProfileChat person={p} close={close}/>}
          {canVisit && !visited && <button className="aa-pill aa-profile-main" onClick={() => visit(p.ndcId || 0)}>
            {profile ? 'Visitar perfil' : canSignIn ? 'Entrar para ver o perfil completo' : 'Como ver o perfil completo'}</button>}
          {canVisit && local && !!profile && <button className="aa-pill" onClick={() => visit(0)}><Globe2 size={15}/>Perfil global</button>}
          {canVisit && !!profile && <small>{visited ? 'Abrir o perfil global também pode registrar uma visita.' : 'O AltAmino pode registrar sua visita ao abrir o perfil.'}</small>}
        </>}
        {failure && <Failure message={failure} retry={own ? () => onVisit(p.ndcId || 0) : undefined}/>}
      </div>
      <div className="aa-profile-tabs">
        <button aria-pressed={section === 'bio'} onClick={() => select('bio')}>Bio</button>
        {local && p.uid && <button aria-pressed={section === 'posts'} onClick={() => select('posts')}>Publicações</button>}
      </div>
      <div className="aa-profile-info">
        {section === 'posts' ? <ProfilePosts person={p} close={close}/> : <>
          {a.since && <p className="aa-profile-since">Desde {new Date(a.since).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>}
          {a.bio ? <RichText text={a.bio}/> : !busy && <p>{visited ? 'Sem biografia.' : 'Biografia indisponível nesta prévia.'}</p>}
          {p.frame?.name && <p className="aa-frame-caption"><Sparkles size={16}/>Moldura · {p.frame.name}</p>}
        </>}
      </div>
    </div>
    {zoom && cover && <Dialog label="Capa do perfil" className="aa-lightbox" close={() => expand(false)}>
      <div className="aa-zoomed"><img referrerPolicy="no-referrer" src={cover} alt="Capa do perfil"/>
        {images.length > 1 && <><button className="aa-gallery-btn prev" aria-label="Anterior" onClick={() => cycle(-1)}><ChevronLeft/></button>
          <button className="aa-gallery-btn next" aria-label="Próxima" onClick={() => cycle(1)}><ChevronRight/></button></>}
      </div>
    </Dialog>}
  </section>;
}

export function ProfileSheet({ person, close, chooseScope = false }: { person: Person; close: () => void; chooseScope?: boolean }) {
  const { profile, visualRevision } = useForum();
  const own = !!profile && person.uid === profile.uid;
  const [current, setCurrent] = useState<Visit>();
  const [local, remember] = useState<Visit>();
  const [busy, loading] = useState(false);
  const [failure, warn] = useState('');
  const request = useRef<AbortController | null>(null);
  const uid = person.uid;
  async function visit(id: number) {
    if (!uid) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    loading(true); warn('');
    try {
      const data = await api<Visit>('/profiles/' + id + '/' + uid + '/visit', { method: 'POST', body: {}, signal: controller.signal });
      if (controller.signal.aborted) return;
      setCurrent(data);
      if (id) remember(data);
    } catch (e) { if (!controller.signal.aborted) warn(describe(e)); }
    finally { if (!controller.signal.aborted) loading(false); }
  }
  useEffect(() => {
    if (own) void visit(person.ndcId || 0);
    return () => request.current?.abort();
  }, [uid, own, visualRevision, person.ndcId]);
  const p = current?.person || person;
  const back = !own && person.ndcId && !p.ndcId ? () => { setCurrent(local); warn(''); } : undefined;
  return createPortal(<Dialog label={own ? 'Meu perfil' : p.ndcId ? 'Perfil na comunidade' : 'Perfil global'}
    className="aa-profile" close={close}>
    <ProfileBody key={p.ndcId} person={p} close={close} own={own} chooseScope={chooseScope}
      canChat={!!current?.canChat} visited={!!current} onVisit={visit} busy={busy} failure={failure} back={back}/>
  </Dialog>, document.body);
}
