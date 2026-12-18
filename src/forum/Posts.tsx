import { artwork } from '../runtime';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import { MessageCircle, Check, Send, X } from 'lucide-react';
import { PostMenu } from './PostActions';
import { api } from '../api';
import { Gallery, RichText, shortText } from './Content';
export { Gallery, RichText, shortText } from './Content';
import { Ago, Avatar, Dialog, Failure, JoinButton, Loading, More, Spinner, useForum, usePages, useRemote } from './shared';
import { Badge, MemberButton, Portrait } from './Members';
import { count, describe, navigate, pageKey, postHash, spaceHash, type Comment, type Detail, type Post } from './model';

const blockTag = /\[([bcius]+)\]/gi;
const labelOf = (post: Post) => post.title.normalize('NFKC').replace(blockTag, '').replace(/[\u3164\u115F\u1160\u2800\u200B\uFEFF]/g, ' ').trim();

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
      return <button key={o.id} disabled={busy || finished} onClick={() => void choose(o.id)} aria-pressed={o.selected} title={count(o.votes) + (o.votes === 1 ? ' voto' : ' votos')}>
        <span className="aa-fill" style={{ width: percentage + '%' }}/>{o.icon && <Avatar src={o.icon} name={o.title} size={26}/>}
        <span dir="auto">{o.title}</span>{o.selected && <Check size={16}/>}<b>{percentage}%</b>
      </button>;
    })}
    <small>{count(total)} {total === 1 ? 'voto' : 'votos'}{finished ? ' · Encerrada' : end ? ' · Até ' + new Date(end).toLocaleDateString('pt-BR') : ''}</small>
    {error && <Failure message={error}/>}
  </section>;
}

export function PostCard({ value, full = false, hide, priority = false, onComment }: {
  value: Post; full?: boolean; hide?: () => void; priority?: boolean; onComment?: () => void;
}) {
  const { login, profile, communityId, join, isMember, compact, postState, updated, share } = useForum();
  const post = postState(value);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState('');
  const key = pageKey(post);
  const byAuthor = full || communityId === post.community.ndcId;
  const c = post.community;
  const title = labelOf(post);
  const preview = shortText(post.content);
  const small = compact && !full;
  const badge = ({ 2: 'Wiki', 3: 'Pergunta', 4: 'Enquete', 6: 'Quiz' } as Record<number, string>)[post.type];
  const heading = title || (preview && !full ? preview.slice(0, 120) : badge || (post.images.length ? 'Imagem' : 'Publicação'));
  async function like() {
    if (!profile) return login();
    if (!isMember(c)) return join(c);
    if (busy) return;
    const target = post.vote > 0 ? 0 : 1;
    setBusy(true); report('');
    try {
      const result = await api<{ vote: number }>('/posts/' + key + '/vote', { method: 'POST', body: { vote: target } });
      updated(post, { vote: result.vote, votes: post.votes - post.vote + result.vote });
    } catch (e) { report(describe(e)); }
    finally { setBusy(false); }
  }
  return <article className={'aa-post' + (small ? ' aa-compact' : '') + (full ? ' aa-full' : '')} data-post={key}>
    <header className="aa-byline">
      {byAuthor ? <>
        <MemberButton person={post.author} className="aa-avatar-link"><Portrait person={post.author} size={small ? 31 : 39}/></MemberButton>
        <div className="aa-first-author">
          <div><MemberButton person={post.author} className="aa-author-name"><bdi>{post.author.nickname}</bdi><Badge person={post.author}/></MemberButton>
            <Ago date={post.date}/></div>
          <a href={spaceHash(c.ndcId)} title={c.name}>em <bdi>{c.name}</bdi></a>
        </div>
      </> : <>
        <a className="aa-space-link" href={spaceHash(c.ndcId)} title={c.name}><Avatar name={c.name} src={c.icon} size={small ? 26 : 32}/><b dir="auto">{c.name}</b></a>
        <span className="aa-dot">•</span><Ago date={post.date}/>
        <MemberButton person={post.author} className="aa-author"><bdi>por {post.author.nickname}</bdi><Badge person={post.author}/></MemberButton>
      </>}
      <div className="aa-push"/>
      {!small && <JoinButton space={c}/>}
    </header>
    {!byAuthor && !small && <MemberButton person={post.author} className="aa-small-person">
      <Portrait person={post.author} size={21}/><bdi>{post.author.nickname}</bdi><Badge person={post.author}/>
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
      <button className="aa-pill aa-heart" title={post.vote > 0 ? 'Descurtir' : 'Curtir'}
        aria-label={post.vote > 0 ? 'Descurtir' : 'Curtir'} aria-pressed={post.vote > 0} disabled={busy} onClick={() => void like()}>
        <img className="aa-post-symbol" alt="" src={artwork(post.vote > 0 ? '/apk/ic_vote_heart.png' : '/apk/ic_vote_none.png')}/>
        <strong>{count(Math.max(0, post.votes))}</strong>
      </button>
      <button className="aa-pill" title="Comentários" aria-label={post.comments + (post.comments === 1 ? ' comentário' : ' comentários')} onClick={() => onComment ? onComment() : navigate(postHash(post) + '?comentarios=1')}>
        <img className="aa-post-symbol" alt="" src={artwork('/apk/ic_comment.png')}/>{count(post.comments)}</button>
      <button className="aa-pill" aria-label="Compartilhar" title="Compartilhar" onClick={() => share(post)}>
        <img className="aa-post-symbol" alt="" src={artwork('/apk/ic_share_grey.png')}/><span className="aa-action-label">Compartilhar</span></button>
      <PostMenu post={post} hide={hide}/>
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
