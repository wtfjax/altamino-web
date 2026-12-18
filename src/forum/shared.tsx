import { artwork } from '../runtime';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, CircleAlert, LoaderCircle, Plus, Check, LockKeyhole, X, RefreshCw, Clock3 } from 'lucide-react';
import { api } from '../api';
import { describe, type ForumActions, type Reference } from './model';

export const ForumContext = createContext<ForumActions | null>(null);
export const useForum = () => useContext(ForumContext)!;

export function useRemote<T>(path: string | null, revision: string | number = 0) {
  const [attempt, retry] = useState(0);
  const key = JSON.stringify([path, revision, attempt]);
  const [response, change] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    api<T>(path, { signal: abort.signal }).then(data => {
      if (!abort.signal.aborted) change({ key, data });
    }).catch(e => { if (!abort.signal.aborted) change({ key, error: describe(e) }); });
    return () => abort.abort();
  }, [path, key]);
  const current = response?.key === key ? response : undefined;
  return { data: current?.data, error: current?.error, loading: Boolean(path && !current), retry: () => retry(a => a + 1) };
}

// Replacing a path (search, account or community) cancels previous requests.
// The first page stays usable even if loading another page fails.
export function usePages<T>(path: string, revision: string | number = 0) {
  const first = useRemote<T>(path, revision);
  const [extra, setExtra] = useState<{ first?: T; pages: T[]; busy?: boolean; failure?: string }>({ pages: [] });
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setExtra({ pages: [] });
    return () => { active.current?.abort(); active.current = null; };
  }, [first.data]);
  const current = first.data === extra.first ? extra : { pages: [] };
  const pages = first.data ? [first.data, ...current.pages] : [];
  async function more(next: string) {
    if (active.current || !first.data) return;
    const controller = new AbortController();
    active.current = controller;
    setExtra({ first: first.data, pages: current.pages, busy: true });
    try {
      const result = await api<T>(path + (path.includes('?') ? '&' : '?') + next, { signal: controller.signal });
      if (!controller.signal.aborted) setExtra({ first: first.data, pages: [...current.pages, result] });
    } catch (e) {
      if (!controller.signal.aborted) setExtra({ first: first.data, pages: current.pages, failure: describe(e) });
    } finally { if (active.current === controller) active.current = null; }
  }
  return { ...first, pages, last: pages[pages.length - 1], more, busy: !!current.busy, failure: current.failure };
}

export function Dialog({ label, className = '', close, children, locked = false, back = false }: {
  label: string; className?: string; close: () => void; children: ReactNode; locked?: boolean; back?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  useEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => { el.close(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog className={'aa-dialog ' + className} ref={ref} aria-label={label}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); if (!locked) close(); }}
    onPointerDown={e => { outside.current = e.currentTarget === e.target; }}
    onClick={e => { if (outside.current && !locked && e.target === e.currentTarget) close(); }}>
    <div className="aa-dialog-body">
      <button className="aa-icon aa-close" type="button" aria-label={back ? 'Voltar ao feed' : 'Fechar'} title="Fechar" disabled={locked} onClick={close}><X size={20}/></button>
      {children}
    </div>
  </dialog>;
}

export function Avatar({ src, name, size = 34 }: { src?: string; name: string; size?: number }) {
  const [failed, fail] = useState('');
  const initial = [...name.trim()][0]?.toLocaleUpperCase('pt-BR') || 'A';
  return <span className="aa-avatar" style={{ width: size, height: size, fontSize: size * .46, backgroundColor: 'hsl(' + ((name.codePointAt(0) || 0) * 43 + name.length * 103) % 360 + ' 39% 36%)' }} aria-hidden>
    {src && failed !== src ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => fail(src)}/> : initial}
  </span>;
}

export function Ago({ date }: { date: string | null }) {
  if (!date || !Number.isFinite(Date.parse(date))) return null;
  const t = new Date(date);
  const seconds = Math.max(0, Math.floor((Date.now() - t.getTime()) / 1000));
  const short = seconds < 60 ? 'agora' : seconds < 3600 ? 'há ' + Math.floor(seconds / 60) + ' min'
    : seconds < 86400 ? 'há ' + Math.floor(seconds / 3600) + ' h'
    : seconds < 604800 ? 'há ' + Math.floor(seconds / 86400) + ' d'
    : t.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(t.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  return <time dateTime={date} title={t.toLocaleString('pt-BR')}>{short}</time>;
}
export function Spinner() { return <LoaderCircle className="spin" size={18} aria-label="Carregando"/>; }
export function More({ busy, error, onClick, children }: { busy?: boolean; error?: string; onClick: () => void; children: ReactNode }) {
  return <div className="aa-more">{error && <p role="alert">{error}</p>}<button type="button" className="aa-pill" disabled={busy} onClick={onClick}>{busy && <Spinner/>}{error ? 'Tentar novamente' : children}</button></div>;
}
export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return <div className="aa-empty">{icon}<h2>{title}</h2>{children}</div>;
}
export function Failure({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="aa-fail" role="alert"><CircleAlert size={20}/><div>{message}</div>{retry && <button className="aa-pill" onClick={retry}><RefreshCw size={15}/>Tentar novamente</button>}</div>;
}
export function Loading({ type = 'feed' }: { type?: 'feed' | 'community' | 'list' | 'text' }) {
  return <div className={'aa-loading aa-loading-' + type} role="status" aria-label="Carregando">
    {Array.from({ length: type === 'list' ? 6 : type === 'feed' ? 2 : 3 }, (_, i) =>
      <div key={i}><i/><span><i/><i/></span>{type === 'feed' && <i/>}</div>)}
  </div>;
}

export function JoinButton({ space, mini = false, showJoined = false }: { space: Reference; mini?: boolean; showJoined?: boolean }) {
  const { isMember, pending, join, chat } = useForum();
  if (isMember(space)) return !showJoined ? null :
    <button className="aa-pill aa-member" onClick={() => chat({ ndcId: space.ndcId })} title="Abrir conversas da comunidade"><Check size={16}/>Participando</button>;
  const waiting = pending.includes(space.ndcId);
  const request = space.joinType === 1;
  const label = waiting ? 'Solicitação enviada' : request ? 'Pedir acesso' : 'Participar';
  return <button type="button" className={mini ? 'aa-icon aa-mini-join' : 'aa-pill aa-join'} title={label + ' · ' + space.name}
    aria-label={label + ' · ' + space.name} disabled={waiting} onClick={() => join(space)}>
    {waiting ? <Clock3 size={16}/> : request ? <LockKeyhole size={15}/> : <Plus size={mini ? 18 : 16}/>}
    {!mini && (waiting ? 'Pendente' : label)}
  </button>;
}

export function Mark({ compact = false }: { compact?: boolean }) {
  return <a className="aa-brand" href="#inicio" aria-label="AltAmino, início"><img src={artwork('/altamino-oficial-pt.png')} alt=""/>{!compact && <span>altamino</span>}</a>;
}

export function GoAll() {
  return <a href="#explorar" className="aa-see">Ver todas <ChevronRight size={16}/></a>;
}

export function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onClose);
  callback.current = onClose;
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) callback.current(); };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { callback.current(); ref.current?.querySelector('button')?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return ref;
}
