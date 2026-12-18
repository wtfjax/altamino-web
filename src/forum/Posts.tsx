import { Fragment, useEffect, useState, useRef, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { ArrowBigDown, ArrowBigUp, ChevronLeft, ChevronRight, Bookmark, BookmarkCheck, MessageCircle, Share, MoreHorizontal,
  EyeOff, ImageOff, Maximize2, Check, Send, X, Copy, BookOpen } from 'lucide-react';
import { api, safeUrl } from '../api';
import { formatLine } from '../presentation.js';
import { Ago, Avatar, Dialog, Failure, JoinButton, Loading, More, Spinner, useDismiss, useForum, usePages, useRemote } from './shared';
import { Badge, MemberButton, Portrait } from './Members';
import { count, describe, navigate, pageKey, postHash, spaceHash, type Comment, type Detail, type Picture, type Post } from './model';

const blockTag = /\[([bcius]+)\]/gi;
const imageTag = /\[IMG=([^\]\n]{1,64})\]/gi;
export function shortText(value: string) {
  return value.normalize('NFKC').replace(imageTag, ' ').replace(blockTag, '')
    .replace(/\[([^\]\n|]+)\|https?:\/\/[^\]\n]+\]/gi, '$1')
    .replace(/https?:\/\/[^\s]{50,}/g, 'Link')
    .replace(/[\u3164\u115F\u1160\u2800\u200B-\u200D\uFEFF]/g, ' ')
    .split('\n').map(x => x.trim()).filter(line => /[\p{L}\p{N}]{2,}|\p{Extended_Pictographic}/u.test(line))
    .join(' ').replace(/\s+/g, ' ').trim().slice(0, 420);
}
const labelOf = (post: Post) => post.title.normalize('NFKC').replace(blockTag, '').replace(/[\u3164\u115F\u1160\u2800\u200B\uFEFF]/g, ' ').trim();

function links(text: string) {
  const out: ReactNode[] = [];
  let start = 0;
  const re = /\[([^\]\n|]{1,120})\|(https?:\/\/[^\s\]]+)\]|https?:\/\/[^\s\]]+/gi;
  for (const match of text.matchAll(re)) {
    const url = safeUrl(match[2] || match[0]);
    if (!url) continue;
    out.push(text.slice(start, match.index), <a href={url} key={match.index} target="_blank" rel="noopener noreferrer nofollow ugc">{match[1] || match[0]}</a>);
    start = match.index + match[0].length;
  }
  out.push(text.slice(start));
  return out;
}

export function RichText({ text, images = [] }: { text: string; images?: Picture[] }) {
  const byKey = new Map(images.filter(p => p.key).map(p => [p.key, p]));
  const inline = new Set<Picture>();
  const cleanText = text.replace(/\r/g, '').replace(/\n{4,}/g, '\n\n\n');
  const body = cleanText.split('\n').map((line, i) => {
    const styled = formatLine(line.trimStart());
    const parts = styled.text.split(imageTag);
    return <div key={i} style={styled.style as CSSProperties} dir="auto">
      {parts.map((value, j) => {
        if (j % 2 === 0) return <Fragment key={j}>{links(value)}</Fragment>;
        const pic = byKey.get(value);
        if (!pic) return null;
        inline.add(pic);
        return <Gallery key={j} images={[pic]} inline/>;
      })}
      {!line && <br/>}
    </div>;
  });
  const rest = images.filter(i => !inline.has(i));
  return <div className="aa-rich">{body}{rest.length > 0 && <Gallery images={rest}/>}</div>;
}

export function Gallery({ images, inline = false, priority = false }: { images: Picture[]; inline?: boolean; priority?: boolean }) {
  const [index, select] = useState(0);
  const [zoom, show] = useState(false);
  const [broken, fail] = useState<string[]>([]);
  const start = useRef<number | null>(null);
  const current = images[index] || images[0];
  const cycle = (n: number) => select(i => (i + n + images.length) % images.length);
  if (!current) return null;
  const controls = images.length > 1 && <>
    <span className="aa-gallery-count" aria-live="polite">{index + 1}/{images.length}</span>
    <button type="button" className="aa-gallery-btn prev" aria-label="Imagem anterior" onClick={() => cycle(-1)}><ChevronLeft size={21}/></button>
    <button type="button" className="aa-gallery-btn next" aria-label="Próxima imagem" onClick={() => cycle(1)}><ChevronRight size={21}/></button>
    {images.length <= 12 && <span className="aa-dots">{images.map((p, i) => <i key={p.url} className={i === index ? 'current' : ''}/>)}</span>}
  </>;
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); cycle(e.key === 'ArrowRight' ? 1 : -1); }
  };
  const touch = {
    onTouchStart: (e: React.TouchEvent) => { start.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (start.current == null || images.length < 2) return;
      const dx = e.changedTouches[0].clientX - start.current;
      if (Math.abs(dx) > 50) cycle(dx < 0 ? 1 : -1);
      start.current = null;
    },
  };
  const bad = broken.includes(current.url);
  return <div className={'aa-gallery' + (inline ? ' aa-inline-img' : '')} onKeyDown={keys} {...touch}>
    {bad ? <span className="aa-image-fail"><ImageOff/>Imagem indisponível</span> :
      <button type="button" className="aa-image" onClick={() => show(true)} aria-label="Ampliar imagem">
        {!inline && <img src={current.url} alt="" aria-hidden className="aa-image-fill" loading={priority ? 'eager' : 'lazy'} referrerPolicy="no-referrer"/>}
        <img className="aa-image-main" src={current.url} alt={'Imagem ' + (index + 1) + ' da publicação'} decoding="async"
          referrerPolicy="no-referrer" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'}
          onError={() => fail(old => [...old, current.url])}/>
        <Maximize2 className="aa-maximize" size={19}/>
      </button>}
    {controls}
    {zoom && <Dialog label="Visualizar imagem" className="aa-lightbox" close={() => show(false)}>
      <div className="aa-zoomed"><img src={current.url} alt={'Imagem ampliada ' + (index + 1)} referrerPolicy="no-referrer"/>{controls}</div>
    </Dialog>}
  </div>;
}

function Poll({ post }: { post: Post }) {
  const { login, profile, isMember, join, updated } = useForum();
  const [busy, change] = useState(false);
  const [error, warn] = useState('');
  if (!post.poll) return null;
  const { options, end } = post.poll;
  const total = options.reduce((a, option) => a + option.votes, 0);
  const finished = Boolean(end && Date.parse(end) <= Date.now());
  async function choose(id: string) {
    if (!profile) return login();
    if (!isMember(post.community)) return join(post.community);
    if (finished || busy) return;
    change(true); warn('');
    try {
      const result = await api<{ post: Post }>('/posts/' + pageKey(post) + '/poll', { method: 'POST', body: { optionId: id } });
      updated(post, { poll: result.post.poll });
    } catch (e) { warn(describe(e)); }
    finally { change(false); }
  }
  return <section className="aa-poll" aria-label="Enquete">
    {options.map(o => {
      const percentage = total ? Math.round(o.votes / total * 100) : 0;
      return <button key={o.id} disabled={busy || finished} onClick={() => void choose(o.id)} aria-pressed={o.selected} title={count(o.votes) + ' votos'}>
        <span className="aa-fill" style={{ width: percentage + '%' }}/>{o.icon && <Avatar src={o.icon} name={o.title} size={26}/>}
        <span dir="auto">{o.title}</span>{o.selected && <Check size={16}/>}<b>{percentage}%</b>
      </button>;
    })}
    <small>{count(total)} {total === 1 ? 'voto' : 'votos'}{finished ? ' · Encerrada' : end ? ' · Até ' + new Date(end).toLocaleDateString('pt-BR') : ''}</small>
    {error && <Failure message={error}/>}
  </section>;
}

function PostMenu({ post, hide }: { post: Post; hide?: () => void }) {
  const [open, show] = useState(false);
  const ref = useDismiss(open, () => show(false));
  const { share, save, saved } = useForum();
  const bookmarked = saved.includes(pageKey(post));
  return <div ref={ref} className="aa-pop">
    <button className="aa-icon aa-more-button" aria-label="Mais opções do post" onClick={() => show(!open)} aria-expanded={open}><MoreHorizontal size={19}/></button>
    {open && <div className="aa-pop-list" onClick={() => show(false)}>
      <button onClick={() => save(post)}><Bookmark size={18}/>{bookmarked ? 'Remover dos salvos' : 'Salvar post'}</button>
      <button onClick={() => share(post)}><Copy size={18}/>Copiar link</button>
      <a href={spaceHash(post.community.ndcId)}><BookOpen size={18}/>Ver comunidade</a>
      {hide && <button onClick={hide}><EyeOff size={18}/>Ocultar do feed</button>}
    </div>}
  </div>;
}

export function PostCard({ value, full = false, hide, priority = false, onComment }: {
  value: Post; full?: boolean; hide?: () => void; priority?: boolean; onComment?: () => void;
}) {
  const { login, profile, saved, save, join, isMember, compact, postState, updated, share } = useForum();
  const post = postState(value);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState('');
  const key = pageKey(post);
  const bookmarked = saved.includes(key);
  const c = post.community;
  const title = labelOf(post);
  const preview = shortText(post.content);
  const small = compact && !full;
  const badge = ({ 2: 'Wiki', 3: 'Pergunta', 4: 'Enquete', 6: 'Quiz' } as Record<number, string>)[post.type];
  const heading = title || (preview && !full ? preview.slice(0, 120) : badge || (post.images.length ? 'Imagem' : 'Publicação'));
  async function vote(direction: number) {
    if (!profile) return login();
    if (!isMember(c)) return join(c);
    if (busy) return;
    const target = post.vote === direction ? 0 : direction;
    setBusy(true); report('');
    try {
      const result = await api<{ vote: number }>('/posts/' + key + '/vote', { method: 'POST', body: { vote: target } });
      updated(post, { vote: result.vote, votes: post.votes - post.vote + result.vote });
    } catch (e) { report(describe(e)); }
    finally { setBusy(false); }
  }
  return <article className={'aa-post' + (small ? ' aa-compact' : '') + (full ? ' aa-full' : '')} data-post={key}>
    <header className="aa-byline">
      <a className="aa-space-link" href={spaceHash(c.ndcId)} title={c.name}><Avatar name={c.name} src={c.icon} size={small ? 26 : 32}/><b dir="auto">{c.name}</b></a>
      <span className="aa-dot">•</span><Ago date={post.date}/>
      {!full && <MemberButton person={post.author} className="aa-author"><bdi>por {post.author.nickname}</bdi><Badge person={post.author}/></MemberButton>}
      <div className="aa-push"/>
      {!small && <JoinButton space={c}/>}
      <PostMenu post={post} hide={hide}/>
    </header>
    {(full || !small) && <MemberButton person={post.author} className={full ? 'aa-post-person' : 'aa-small-person'}>
      <Portrait person={post.author} size={full ? 30 : 21}/><bdi>{post.author.nickname}</bdi><Badge person={post.author}/>
    </MemberButton>}
    {small && post.images.length > 0 && <a className="aa-thumbnail" href={postHash(post)}><img referrerPolicy="no-referrer" loading="lazy" src={post.images[0].url} alt="Abrir publicação"/></a>}
    <h2 dir="auto" className="aa-post-title">
      {full ? heading : <a href={postHash(post)}>{heading}</a>}
      {badge && heading !== badge && <span className="aa-tag">{badge}</span>}
    </h2>
    {full ? <RichText text={post.content} images={post.images}/> : !small && <>
      {!!preview && !!title && preview !== title && (!post.images.length || preview.length <= 190) &&
        <a href={postHash(post)} className={'aa-excerpt' + (post.images.length ? ' aa-short' : '')} dir="auto">{preview}</a>}
      {!!post.images.length && <Gallery images={post.images} priority={priority}/>}
    </>}
    {post.poll && !small && <Poll post={post}/>}
    <footer className="aa-actions">
      <div className={'aa-vote ' + (post.vote > 0 ? 'up' : post.vote < 0 ? 'down' : '')}>
        <button className="up" title="Votar a favor" aria-label="Votar a favor" aria-pressed={post.vote > 0} disabled={busy} onClick={() => void vote(1)}><ArrowBigUp fill={post.vote > 0 ? 'currentColor' : 'none'} size={21}/></button>
        <strong>{count(post.votes)}</strong>
        <button className="down" title="Votar contra" aria-label="Votar contra" aria-pressed={post.vote < 0} disabled={busy} onClick={() => void vote(-1)}><ArrowBigDown fill={post.vote < 0 ? 'currentColor' : 'none'} size={21}/></button>
      </div>
      <button className="aa-pill" title="Comentários" aria-label={post.comments + (post.comments === 1 ? ' comentário' : ' comentários')} onClick={() => onComment ? onComment() : navigate(postHash(post) + '?comentarios=1')}><MessageCircle size={18}/>{count(post.comments)}</button>
      <button className="aa-pill" aria-label="Compartilhar" title="Compartilhar" onClick={() => share(post)}><Share size={17}/><span className="aa-action-label">Compartilhar</span></button>
      <button className="aa-pill aa-bookmark" aria-label={bookmarked ? 'Remover dos salvos' : 'Salvar post'} title={bookmarked ? 'Remover dos salvos' : 'Salvar post'} aria-pressed={bookmarked} onClick={() => save(post)}>
        {bookmarked ? <BookmarkCheck size={18}/> : <Bookmark size={18}/>}<span className="aa-action-label">{bookmarked ? 'Salvo' : 'Salvar'}</span>
      </button>
    </footer>
    {message && <Failure message={message}/>}
  </article>;
}

type CommentsPage = { comments: Comment[]; next: number; more: boolean };
function ReplyList({ url, onReply }: { url: string; onReply: (c: Comment) => void }) {
  const replies = usePages<CommentsPage>(url);
  if (replies.error) return <Failure message={replies.error} retry={replies.retry}/>;
  if (replies.loading) return <Spinner/>;
  return <div className="aa-replies">
    {replies.pages.flatMap(p => p.comments).map(c => <CommentRow comment={c} key={c.id} url={url} onReply={onReply} child/>)}
    {replies.last?.more && <More busy={replies.busy} error={replies.failure} onClick={() => void replies.more('start=' + replies.last.next)}>Mais respostas</More>}
  </div>;
}

function CommentRow({ comment: c, url, onReply, child = false, initialOpen = false }: {
  comment: Comment; url: string; onReply: (c: Comment) => void; child?: boolean; initialOpen?: boolean;
}) {
  const { profile, login } = useForum();
  const [open, toggle] = useState(initialOpen);
  return <article className="aa-comment">
    <header><MemberButton person={c.author}><Portrait person={c.author} size={30}/><b dir="auto">{c.author.nickname}</b><Badge person={c.author}/></MemberButton><span>•</span><Ago date={c.date}/></header>
    <div className="aa-comment-body"><RichText text={c.content} images={c.images}/>
      <div className="aa-comment-links">
        <button onClick={() => onReply(c)}>Responder</button>
        {!child && c.replies > 0 && <button onClick={() => !profile && c.replies > c.preview.length ? login() : toggle(!open)}>
          {open ? 'Recolher' : count(c.replies) + (c.replies === 1 ? ' resposta' : ' respostas')}
        </button>}
      </div>
      {!child && open && (profile ? <ReplyList url={url + '/' + c.id} onReply={onReply}/> :
        c.preview.map(p => <CommentRow comment={p} key={p.id} url={url} onReply={onReply} child/>))}
    </div>
  </article>;
}

function Discussion({ post: reference, jump }: { post: Post; jump: boolean }) {
  const { profile, login, isMember, join, postState, updated } = useForum();
  const post = postState(reference);
  const [revision, refresh] = useState(0);
  const [latest, setLatest] = useState<Comment | null>(null);
  const [expanded, expand] = useState('');
  const url = '/posts/' + pageKey(post) + '/comments';
  const result = usePages<CommentsPage>(url, revision);
  const [reply, replying] = useState<Comment | null>(null);
  const [text, write] = useState('');
  const [sending, send] = useState(false);
  const [error, warn] = useState('');
  const form = useRef<HTMLTextAreaElement>(null);
  const section = useRef<HTMLElement>(null);
  const permitted = !!profile && isMember(post.community);
  function startReply(c: Comment) {
    if (!profile) return login();
    if (!permitted) return join(post.community);
    replying(c); form.current?.focus(); form.current?.scrollIntoView({ block: 'center' });
  }
  const scroll = () => section.current?.scrollIntoView({ block: 'start' });
  useEffect(() => {
    if (!jump || !section.current) return;
    // Images in a long post can finish loading after the first scroll.
    // Follow the comments as they move until the reader interacts with the page.
    const el = section.current;
    const container = el.closest('dialog');
    const observer = new ResizeObserver(scroll);
    if (el.previousElementSibling) observer.observe(el.previousElementSibling);
    observer.observe(el);
    const handle = requestAnimationFrame(scroll);
    const inputs = ['wheel', 'pointerdown', 'touchstart', 'keydown'];
    function stop() {
      observer.disconnect(); cancelAnimationFrame(handle);
      inputs.forEach(event => container?.removeEventListener(event, stop));
    }
    inputs.forEach(event => container?.addEventListener(event, stop, { passive: true }));
    return stop;
  }, [jump]);
  async function postComment(e: FormEvent) {
    e.preventDefault();
    if (!permitted || sending || !text.trim()) return;
    send(true); warn('');
    try {
      const data = await api<{ comment: Comment }>(url, { method: 'POST', body: { content: text, respondTo: reply?.id } });
      if (!reply) setLatest(data.comment);
      expand(reply?.id || '');
      updated(post, { comments: post.comments + 1 });
      write(''); replying(null); refresh(n => n + 1);
    } catch (e) { warn(describe(e)); }
    finally { send(false); }
  }
  const comments = [...new Map(result.pages.flatMap(p => p.comments).map(c => [c.id, c])).values()];
  if (latest && !comments.some(c => c.id === latest.id)) comments.unshift(latest);
  return <>
    <PostCard value={post} full onComment={scroll}/>
    <section className="aa-discussion" ref={section}>
      <h3>Comentários <span>{count(post.comments)}</span></h3>
      {permitted ? <form onSubmit={postComment}>
        {reply && <div className="aa-replying">Respondendo a {reply.author.nickname}<button type="button" aria-label="Cancelar resposta" onClick={() => replying(null)}><X size={16}/></button></div>}
        <textarea ref={form} value={text} disabled={sending} onChange={e => write(e.target.value)} maxLength={5000} rows={2} aria-label="Comentário" placeholder="Compartilhe sua opinião"/>
        <button className="aa-pill aa-primary" type="submit" disabled={!text.trim() || sending}>{sending ? <Spinner/> : <Send size={16}/>}{reply ? 'Responder' : 'Comentar'}</button>
      </form> : <button className="aa-comment-login" onClick={() => !profile ? login() : join(post.community)}>
        <MessageCircle size={20}/>{!profile ? 'Entre para comentar' : 'Participe da comunidade para comentar'}
      </button>}
      {error && <Failure message={error}/>}
      {result.error && <Failure message={result.error} retry={result.retry}/>}
      {result.loading && !comments.length ? <Loading type="text"/> : !result.error && !comments.length ? <p className="aa-hint">Ainda não há comentários.</p> : null}
      {comments.map(c => <CommentRow key={c.id + ':' + revision} comment={c} url={url} onReply={startReply} initialOpen={expanded === c.id || c.preview.some(v => v.id === expanded)}/>)}
      {result.last?.more && <More busy={result.busy} error={result.failure} onClick={() => void result.more('start=' + result.last.next)}>Mais comentários</More>}
    </section>
  </>;
}

export function Reader({ id, close, jump, revision }: { id: string; close: () => void; jump: boolean; revision: string }) {
  const result = useRemote<Detail>('/posts/' + id, revision);
  return <Dialog label="Publicação" close={close} className="aa-reader" back>
    {result.error ? <Failure message={result.error} retry={result.retry}/> :
      result.data ? <Discussion post={result.data.post} jump={jump}/> : <Loading/>}
  </Dialog>;
}
