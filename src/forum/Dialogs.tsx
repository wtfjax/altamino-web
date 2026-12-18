import { artwork } from '../runtime';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, Copy, Eye, EyeOff, ImagePlus, Link2, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { canSignIn, direct, pages, portable, extension, calls } from '../runtime';
import { api } from '../api';
import { type Auth, type Post, type Reference, describe, mediaFile, navigate, pageKey, postHash } from './model';
import { ProfileSheet, chatPerson } from './Profile';
import { Avatar, Dialog, Failure, Loading, Spinner, useForum } from './shared';

export function Login({ close, success }: { close: () => void; success: (a: Auth) => void }) {
  const [visible, reveal] = useState(false);
  const [error, report] = useState('');
  const [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const input = form.elements.namedItem('password') as HTMLInputElement;
    const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
    wait(true); report('');
    try {
      const user = await api<Auth>('/auth/login', { method: 'POST', body: { email, password: input.value } });
      success(user);
    } catch (e) { report(describe(e)); }
    finally { input.value = ''; wait(false); }
  }
  if (!canSignIn) return <Dialog label="Usar minha conta" close={close} className="aa-login">
    <img className="aa-dialog-logo" src={artwork('/altamino-oficial-pt.png')} width="52" height="52" alt=""/>
    <h2>Usar minha conta</h2>
    {pages ? <>
      <p>Aqui você pode ler posts e explorar comunidades sem entrar. Para conversar, publicar e ver sua carteira no PC, use a edição portátil.</p>
      <ol className="aa-portable-steps">
        <li>Baixe e extraia o arquivo ZIP.</li>
        <li>Abra <strong>AltAmino.html</strong> no navegador.</li>
        <li>Entre com a mesma conta do aplicativo.</li>
      </ol>
      <a href="./AltAmino-portatil.zip" className="aa-pill aa-primary aa-block" download>Baixar edição portátil</a>
      <small className="aa-security"><LockKeyhole size={16}/>O GitHub Pages não recebe sua senha. A edição portátil acessa o AltAmino diretamente e exige internet.</small>
    </> : <p>{portable ? 'Abra o arquivo AltAmino.html diretamente no PC para entrar na conta.' :
      'Para proteger sua conta, abra este site pelo endereço seguro que começa com https://.'}</p>}
    <button className="aa-link" onClick={close}>Continuar sem entrar</button>
  </Dialog>;
  return <Dialog label="Entrar no AltAmino" close={close} locked={busy} className="aa-login aa-sign-in">
    <div className="aa-login-header">
      <img className="aa-dialog-logo" src={artwork('/altamino-oficial-pt.png')} width="54" height="54" alt=""/>
      <div><small>{extension ? 'EXTENSÃO DE CHAMADAS' : 'ALTAMINO WEB'}</small><h2>Entrar no AltAmino</h2></div>
    </div>
    <p>{extension ? 'Entre de novo nesta aba para acessar as chamadas. Sua sessão do site fica separada.' :
      'Use sua conta do aplicativo para conversar, comentar e acompanhar suas comunidades.'}</p>
    <form className="aa-form" onSubmit={e => void submit(e)}>
      <label>E-mail<input name="email" type="email" autoComplete="username" maxLength={254} placeholder="voce@exemplo.com" required disabled={busy}/></label>
      <div className="aa-password">
        <label>Senha<input name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required disabled={busy} maxLength={1024} placeholder="Sua senha"/></label>
        <button className="aa-icon" type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => reveal(!visible)}>
          {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
        </button>
      </div>
      {error && <Failure message={error}/>}
      <button className="aa-pill aa-primary aa-block" type="submit" disabled={busy}>{busy && <Spinner/>}{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
    <button type="button" className="aa-pill aa-block aa-guest" onClick={close} disabled={busy}>Continuar sem entrar</button>
    <small className="aa-security"><LockKeyhole size={16}/>{direct ?
      'Cliente independente. A senha vai direto ao AltAmino. Fechar ou recarregar a aba encerra a sessão.' :
      'Cliente independente. O servidor local usa a senha só para entrar e não a salva.'}</small>
  </Dialog>;
}

export function Join({ space, close, completed }: { space: Reference; close: () => void; completed: (c: Reference, pending: boolean) => void }) {
  const [busy, wait] = useState(false);
  const [message, write] = useState('');
  const [error, report] = useState('');
  const request = space.joinType === 1;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    wait(true); report('');
    try {
      const result = await api<{ joined: boolean; pending?: boolean }>('/spaces/' + space.ndcId + '/join',
        { method: 'POST', body: { action: request ? 'request' : 'join', message: message.trim() } });
      if (!result.joined && !result.pending) throw new Error('O AltAmino não confirmou sua entrada.');
      completed(space, Boolean(result.pending));
    } catch (e) { report(describe(e)); }
    finally { wait(false); }
  }
  return <Dialog label="Participar da comunidade" close={close} locked={busy} className="aa-join-dialog">
    <Avatar name={space.name} src={space.icon} size={64}/><h2>{space.name}</h2>
    {space.joinType > 1 ? <p>Você precisa de um convite da equipe para participar.</p> :
      <form className="aa-form" onSubmit={e => void submit(e)}>
        <p>{request ? 'A equipe vai analisar sua solicitação de entrada.' : 'Quer participar desta comunidade com sua conta do AltAmino?'}</p>
        {request && <label>Mensagem para a equipe<textarea maxLength={500} rows={4} value={message} onChange={e => write(e.target.value)} placeholder="Apresente-se (opcional)"/></label>}
        {error && <Failure message={error}/>}
        <div className="aa-form-buttons"><button type="button" className="aa-pill" onClick={close} disabled={busy}>Cancelar</button>
          <button className="aa-pill aa-primary" type="submit" disabled={busy}>{busy && <Spinner/>}{request ? 'Enviar solicitação' : 'Participar'}</button></div>
      </form>}
  </Dialog>;
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });
}
function Preview({ file, remove }: { file: File; remove?: () => void }) {
  const [src, load] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    load(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <span className="aa-preview">{src && <img src={src} alt={file.name}/>}
    <button type="button" aria-label={'Remover ' + file.name} className="aa-icon" disabled={!remove} onClick={remove}><X size={15}/></button>
  </span>;
}
export function Composer({ id, close, loading, error: problem, retry }: {
  id?: number; close: () => void; loading: boolean; error?: string; retry: () => void;
}) {
  const { joined, notice, refresh } = useForum();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [ndc, select] = useState(id || 0);
  const [files, setFiles] = useState<File[]>([]);
  const [error, report] = useState('');
  const [status, wait] = useState('');
  const [confirm, ask] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const busy = !!status;
  function maybeClose() {
    if (title || content || files.length) ask(true);
    else close();
  }
  function choose(selected: File[]) {
    try {
      selected.forEach(mediaFile);
      if (selected.length + files.length > 8) throw new Error('O limite é de oito imagens por publicação.');
      setFiles(old => [...old, ...selected]); report('');
    } catch (e) { report(describe(e)); }
  }
  async function publish(e: FormEvent) {
    e.preventDefault();
    if (busy || !title.trim() || !ndc || !joined.some(c => c.ndcId === ndc)) return;
    report(''); wait('Preparando…');
    try {
      const images: string[] = [];
      for (const file of files) {
        wait('Enviando imagem ' + (images.length + 1) + ' de ' + files.length + '…');
        let url = uploaded.current.get(file);
        if (!url) {
          const data = await readFile(file);
          const response = await api<{ url: string }>('/media', { method: 'POST', body: { data, contentType: file.type } });
          url = response.url; uploaded.current.set(file, url);
        }
        images.push(url);
      }
      wait('Publicando…');
      const { post } = await api<{ post: Post }>('/posts/' + ndc, { method: 'POST', body: { title: title.trim(), content: content.trim(), images } });
      close(); refresh(); notice('Post publicado em ' + post.community.name); navigate(postHash(post));
    } catch (e) { report(describe(e)); }
    finally { wait(''); }
  }
  return <Dialog label="Criar publicação" close={maybeClose} locked={busy} className="aa-compose-dialog">
    <h2>Criar publicação</h2>
    {loading ? <Loading type="list"/> : problem ? <Failure message={problem} retry={retry}/> :
      !joined.length ? <><p>Participe de uma comunidade para publicar nela.</p><button className="aa-pill aa-primary" onClick={() => { close(); navigate('#explorar'); }}>Explorar comunidades</button></> :
      <form className="aa-form" onSubmit={e => void publish(e)}>
        <label>Comunidade<select required value={ndc || ''} disabled={busy} onChange={e => select(Number(e.target.value))}>
          <option value="" disabled>Escolha uma comunidade</option>{joined.map(c => <option key={c.ndcId} value={c.ndcId}>{c.name}</option>)}
        </select></label>
        <label>Título <input value={title} onChange={e => setTitle(e.target.value)} maxLength={300} placeholder="Dê um título ao seu post" required disabled={busy}/></label>
        <label>Texto<textarea value={content} onChange={e => setContent(e.target.value)} rows={6} maxLength={20000} placeholder="Escreva aqui (opcional)" disabled={busy}/></label>
        {files.length > 0 && <div className="aa-previews">{files.map((f, i) => <Preview file={f} key={i}
          remove={busy ? undefined : () => setFiles(old => old.filter((_, n) => n !== i))}/>)}</div>}
        <input type="file" hidden multiple accept="image/png,image/gif,image/jpeg,image/webp" ref={input}
          onChange={e => { choose(Array.from(e.target.files || [])); e.target.value = ''; }}/>
        <small>Até 8 imagens de 8 MB cada. O envio começa quando você clicar em Publicar.</small>
        {error && <Failure message={error}/>}
        <div className="aa-form-buttons">
          <button type="button" className="aa-pill" disabled={busy || files.length >= 8} onClick={() => input.current?.click()}><ImagePlus size={18}/>Imagens</button>
          <button className="aa-pill aa-primary" type="submit" disabled={busy || !title.trim() || !joined.some(c => c.ndcId === ndc)}>{busy && <Spinner/>}{status || 'Publicar'}</button>
        </div>
      </form>}
    {confirm && <Dialog label="Descartar rascunho" close={() => ask(false)}>
      <h2>Descartar rascunho?</h2><p>O texto e as imagens desta publicação não ficarão salvos.</p>
      <div className="aa-form-buttons"><button className="aa-pill" onClick={() => ask(false)}>Continuar editando</button><button className="aa-pill aa-primary" onClick={close}>Descartar</button></div>
    </Dialog>}
  </Dialog>;
}

export function Share({ post, close }: { post: Post; close: () => void }) {
  const { profile, login } = useForum();
  const [link, change] = useState('');
  const [error, report] = useState('');
  const [busy, wait] = useState(false);
  const [copied, check] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const file = extension || location.protocol === 'file:';
  const hosted = direct && !file;
  const url = link || (file ? postHash(post) : location.origin + location.pathname + postHash(post));
  async function generate() {
    if (!profile) return login();
    wait(true); report(''); check(false);
    try {
      const data = await api<{ url: string }>('/posts/' + pageKey(post) + '/link', { method: 'POST', body: {} });
      change(data.url);
    } catch (e) { report(describe(e)); }
    finally { wait(false); }
  }
  async function copy() {
    report(''); check(false);
    try { await navigator.clipboard.writeText(url); check(true); }
    catch { input.current?.select(); report('O navegador bloqueou a cópia. Selecione e copie o endereço acima.'); }
  }
  return <Dialog label="Compartilhar publicação" close={close} locked={busy}>
    <h2>Compartilhar</h2>
    <p>{link ? 'Link do AltAmino para abrir no aplicativo ou no site.' : file ? 'Esta referência identifica o post nesta edição. Para compartilhar fora dela, gere o link do AltAmino.' : hosted ? 'Link para abrir a publicação nesta edição do site.' : 'O endereço local funciona neste computador.'}</p>
    <input className="aa-url" value={url} readOnly ref={input} aria-label="Endereço da publicação" onFocus={e => e.target.select()}/>
    {error && <Failure message={error}/>}
    <button className="aa-pill aa-primary aa-block" onClick={() => void copy()}>{copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? 'Copiado' : link ? 'Copiar link do AltAmino' : file ? 'Copiar referência' : hosted ? 'Copiar link do site' : 'Copiar link local'}</button>
    {post.community.public && !link && <button className="aa-pill aa-block" onClick={() => void generate()} disabled={busy}>
      {busy ? <Spinner/> : <Link2 size={16}/>}{profile ? 'Gerar link do AltAmino' : 'Entrar para gerar link do AltAmino'}
    </button>}
  </Dialog>;
}

export function Info({ page, close }: { page: 'about' | 'privacy' | 'profile'; close: () => void }) {
  const { profile, joined, communityId } = useForum();
  const local = joined.find(c => c.ndcId === communityId);
  if (page === 'profile' && profile) return <ProfileSheet person={chatPerson(profile, local?.ndcId || 0, local?.name)} chooseScope close={close}/>;
  const label = page === 'privacy' ? 'Privacidade' : 'Sobre o AltAmino Web';
  return <Dialog label={label} close={close} className="aa-info">
    {page === 'privacy' ? <><ShieldCheck size={34}/><h2>{label}</h2>
      <p>{!canSignIn ? 'Esta edição é para leitura pública. Ela não recebe senha nem inicia sessão.' : direct ?
        'A senha vai diretamente ao AltAmino. A sessão fica na memória desta aba por até oito horas. Sair, fechar ou atualizar a aba remove a sessão deste navegador.' :
        'O servidor local mantém sua sessão em memória. A senha só é usada para entrar. Sair da conta encerra a sessão local.'}</p>
      {extension && <p>Para receber eventos e participar de chamadas, a extensão usa a identificação da sessão ao conectar a própria aba ao AltAmino. A autorização temporária é retirada ao abrir a conexão ou se a tentativa falhar.</p>}
      {(extension || location.origin === 'https://altamino-web.vercel.app') && <p>O site reconhece a extensão para ocultar o convite de instalação. Ao clicar em Ouvir ou Falar, a aba da extensão recebe os identificadores da comunidade e da conversa e o modo escolhido. Ela pede um login próprio. Abrir o chat não liga o microfone.</p>}
      <p>O navegador guarda suas preferências de tema, idioma, visualização e os links dos posts públicos que você salvar. Esses links ficam disponíveis a quem usar este navegador.</p>
      <p>Os dados, as imagens e as ações vêm do serviço AltAmino. {canSignIn && 'Seus posts, comentários e mensagens são reais.'} {calls && 'As chamadas só começam quando você escolhe participar.'}</p>
      {canSignIn && <><p>O saldo de Amino Coins é compartilhado entre comunidades. A loja mostra o valor antes da confirmação. Compras e alterações de aparência ficam na sua conta.</p>
      <p>Ao chegar ao fim de uma conversa, o site marca as mensagens como lidas. Rascunhos do chat ficam apenas na aba e somem ao sair da conta ou recarregar.</p>
      <p>O AltAmino pode registrar visitas ao abrir o perfil completo de alguém. A prévia do feed usa os dados da publicação.</p></>}
    </> : <><img className="aa-dialog-logo" src={artwork('/altamino-oficial-pt.png')} width="48" height="48" alt=""/><h2>{label}</h2>
      <p>{!canSignIn ? 'Cliente independente de leitura pública do AltAmino.' : 'Cliente web independente para ler, publicar e conversar no AltAmino.'}</p>
      <p>Cada comunidade escolhe o próprio tema, as abas e a página de entrada. Abra Níveis para conferir os títulos e a reputação. Na Loja, escolha uma comunidade para personalizar o perfil e os chats.</p>
      <p>O início percorre as comunidades em alta no idioma escolhido, até seis por página. Cada página é ordenada pelo filtro escolhido. Abra uma comunidade para ver só as publicações dela.</p>
      <p>{!calls ? 'Esta edição busca os dados no AltAmino. Veja Chamadas no PC no menu para testar a extensão.' :
        'As chamadas de voz, vídeo e projeção são experimentais. A compatibilidade com o aplicativo Android ainda está em teste.'}</p>
      <a href="https://altamino.top/" target="_blank" rel="noopener noreferrer" className="aa-link">Abrir site do AltAmino <ArrowUpRight size={16}/></a>
    </>}
  </Dialog>;
}
