import { artwork } from '../runtime';
import { useState, type FormEvent } from 'react';
import { Bookmark, BookmarkCheck, BookOpen, Copy, EyeOff } from 'lucide-react';
import { api } from '../api';
import { describe, navigate, pageKey, postHash, spaceHash, type Post } from './model';
import { Dialog, Failure, Spinner, useDismiss, useForum } from './shared';

type Draft = { title: string; credit: string; url: string; confirmation: string };
const reasons = [
  [0, 'Bullying ou assédio'], [1, 'Conteúdo impróprio'], [2, 'Spam'], [3, 'Roubo de arte'],
  [4, 'Fora do tema'], [5, 'Provocação ou trolling'], [200, 'Outro motivo'],
] as const;

function Review({ post, close }: { post: Post; close: () => void }) {
  const [reason, choose] = useState('');
  const [message, write] = useState('');
  const [sent, done] = useState(false);
  const [busy, start] = useState(false);
  const [error, warn] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !reason || sent) return;
    start(true); warn('');
    try {
      const result = await api<{ sent: boolean }>('/posts/' + pageKey(post) + '/review', {
        method: 'POST', body: { reason: Number(reason), message },
      });
      if (result.sent) done(true);
      else warn('O AltAmino não confirmou a denúncia.');
    } catch (e) { warn(describe(e)); }
    finally { start(false); }
  }
  return <Dialog className="aa-review" label="Marcar para revisão" close={close} locked={busy}>
    <h2>{sent ? 'Enviado para revisão' : 'Marcar para revisão'}</h2>
    {sent ? <><p role="status">A equipe de moderação de {post.community.name} recebeu sua denúncia.</p>
      <button type="button" className="aa-pill" onClick={close}>Concluir</button></> :
    <form className="aa-form" onSubmit={submit}>
      <p>A moderação de <bdi>{post.community.name}</bdi> poderá revisar esta publicação de <bdi>{post.author.nickname}</bdi>.</p>
      <label>Motivo<select required value={reason} disabled={busy} onChange={e => choose(e.target.value)}>
        <option value="">Escolha um motivo</option>
        {reasons.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select></label>
      <label>Detalhes (opcional)<textarea placeholder="O que a equipe precisa saber?" rows={4} value={message}
        disabled={busy} maxLength={2000} onChange={e => write(e.target.value)}/></label>
      <small>Se você já enviou uma denúncia deste post e ela estiver aberta, os novos dados vão substituir os anteriores.</small>
      {error && <Failure message={error}/>}
      <div className="aa-form-buttons"><button type="button" disabled={busy} className="aa-pill" onClick={close}>Cancelar</button>
        <button type="submit" disabled={busy || !reason} className="aa-pill aa-primary">{busy && <Spinner/>}Enviar denúncia</button></div>
    </form>}
  </Dialog>;
}

export function PostMenu({ post, hide }: { post: Post; hide?: () => void }) {
  const [open, show] = useState(false);
  const [above, position] = useState(false);
  const [action, setAction] = useState<'review' | 'repost'>();
  const [draft, setDraft] = useState<Draft>();
  const [note, write] = useState('');
  const [busy, start] = useState(false);
  const [error, warn] = useState('');
  const ref = useDismiss(open, () => show(false));
  const { share, save, saved, profile, login, isMember, join, refresh, notice } = useForum();
  const bookmarked = saved.includes(pageKey(post));
  function close() { setAction(undefined); setDraft(undefined); write(''); warn(''); }
  async function choose(which: 'review' | 'repost') {
    if (!profile) return login();
    if (!isMember(post.community)) return join(post.community);
    setAction(which);
    if (which === 'review') return;
    start(true); warn('');
    try {
      setDraft(await api<Draft>('/posts/' + pageKey(post) + '/repost/preview', { method: 'POST', body: {} }));
    } catch (e) { warn(describe(e)); }
    finally { start(false); }
  }
  async function publish(e: FormEvent) {
    e.preventDefault();
    if (busy || !draft) return;
    start(true); warn('');
    try {
      const result = await api<{ post: Post }>('/posts/' + pageKey(post) + '/repost', {
        method: 'POST', body: { confirmation: draft.confirmation, note },
      });
      close(); refresh(); navigate(postHash(result.post)); notice('Repost com link publicado.');
    } catch (e) {
      setDraft(undefined);
      warn(describe(e) + ' Confira o feed antes de publicar de novo.');
    } finally { start(false); }
  }
  return <div ref={ref} className="aa-pop aa-post-menu">
    <button className="aa-icon aa-more-button" aria-label="Mais opções do post" onClick={e => {
      const rect = e.currentTarget.getBoundingClientRect();
      position(rect.top > 270 && innerHeight - rect.bottom < 270);
      show(!open);
    }} aria-expanded={open}><img className="aa-post-symbol" src={artwork('/apk/ic_share_more.png')} width="23" height="20" alt=""/></button>
    {open && <div className={'aa-pop-list' + (above ? ' aa-above' : '')} onClick={() => show(false)}>
      {post.community.public && <button onClick={() => void choose('repost')}>
        <img className="aa-post-symbol" src={artwork('/apk/ic_link_share_repost.png')} alt=""/>Repostar com link</button>}
      <button onClick={() => save(post)}>{bookmarked ? <BookmarkCheck size={18}/> : <Bookmark size={18}/>}{bookmarked ? 'Remover dos salvos' : 'Salvar post'}</button>
      <button onClick={() => share(post)}><Copy size={18}/>Copiar link</button>
      <a href={spaceHash(post.community.ndcId)}><BookOpen size={18}/>Ver comunidade</a>
      {hide && <button onClick={hide}><EyeOff size={18}/>Ocultar do feed</button>}
      {(!profile || post.author.uid !== profile.uid) && <button onClick={() => void choose('review')}>
        <img className="aa-post-symbol" src={artwork('/apk/ic_flag_grey.png')} alt=""/>Marcar para revisão</button>}
    </div>}
    {action === 'review' && <Review post={post} close={close}/>}
    {action === 'repost' && <Dialog className="aa-repost" label="Repostar com link" close={close} locked={busy}>
      <h2>Repostar com link</h2>
      <p>Será publicado um novo blog em <bdi>{post.community.name}</bdi>, com crédito e link para o original.</p>
      {draft ? <form className="aa-form" onSubmit={publish}>
        <label>Seu comentário (opcional)<textarea rows={3} maxLength={2000} placeholder="Acrescente um comentário"
          disabled={busy} value={note} onChange={e => write(e.target.value)}/></label>
        <div className="aa-repost-preview">
          <strong dir="auto">{draft.title}</strong>
          {note.trim() && <p dir="auto">{note.trim()}</p>}
          <span dir="auto">{draft.credit.split('\n')[0]}</span>
          <a href={draft.url} target="_blank" rel="noopener noreferrer">{draft.url}</a>
        </div>
        <div className="aa-form-buttons"><button type="button" className="aa-pill" disabled={busy} onClick={close}>Cancelar</button>
          <button className="aa-pill aa-primary" disabled={busy}>{busy && <Spinner/>}Publicar repost</button></div>
      </form> : busy ? <Spinner/> : <Failure message={error}/>}
    </Dialog>}
  </div>;
}
