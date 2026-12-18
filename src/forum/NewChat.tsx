import { useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronRight, Link2, MessageCircle, Search, UserPlus } from 'lucide-react';
import { api } from '../api';
import type { Community, Chat } from '../types';
import { describe } from './model';
import { Avatar, Dialog, Failure, Loading, More, Spinner, usePages } from './shared';

type Contact = { uid: string; nickname: string; icon?: string; handle?: string };
type Target = { ndcId: number; chat: Chat };

function SearchResults({ term, scope, busy, select }: {
  term: string; scope: number; busy: string; select: (person: Contact) => void;
}) {
  const url = '/chats/people?' + new URLSearchParams({ ndcId: String(scope), q: term });
  const result = usePages<{ people: Contact[]; cursor?: string }>(url);
  if (result.loading) return <Loading type="list"/>;
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  const contacts = [...new Map(result.pages.flatMap(r => r.people).map(p => [p.uid, p])).values()];
  return <div className="aa-people">
    {!contacts.length && <p>Nenhum perfil disponível com esse nome.</p>}
    {contacts.map(p => <button type="button" key={p.uid} className="aa-chat-contact" disabled={!!busy} onClick={() => select(p)}>
      <Avatar name={p.nickname} src={p.icon} size={42}/>
      <span><b dir="auto">{p.nickname}</b>{p.handle && <small>@{p.handle}</small>}</span>
      {busy === p.uid ? <Spinner/> : <ChevronRight size={18}/>}
    </button>)}
    {result.last?.cursor && <More busy={result.busy} error={result.failure} onClick={() => void result.more('cursor=' + encodeURIComponent(result.last.cursor!))}>Mais perfis</More>}
  </div>;
}

export function NewChat({ scope, communities, close, opened, byLink }: {
  scope: number; communities: Community[]; close: () => void; opened: (item: Target) => void; byLink: () => void;
}) {
  const [ndcId, choose] = useState(scope);
  const [query, setQuery] = useState('');
  const [term, search] = useState('');
  const [person, pick] = useState<Contact>();
  const [busy, wait] = useState('');
  const [error, fail] = useState('');
  const label = communities.find(c => c.ndcId === ndcId)?.name ?? 'AltAmino global';
  function find(e: FormEvent) {
    e.preventDefault(); fail(''); search(query.trim());
  }
  async function open(p: Contact, invite = false) {
    if (busy) return;
    wait(p.uid); fail('');
    try {
      const result = await api<Target | { needsInvitation: true }>('/chats/direct', {
        method: 'POST', body: { ndcId, uid: p.uid, invite },
      });
      if ('needsInvitation' in result) pick(p);
      else opened(result);
    } catch (e) { fail(describe(e)); }
    finally { wait(''); }
  }
  return <Dialog label="Nova conversa" className="aa-new-chat" close={close} locked={!!busy}>
    {person ? <>
      <h2>Convidar para conversar?</h2>
      <div className="aa-chat-contact"><Avatar name={person.nickname} src={person.icon} size={48}/>
        <span><b dir="auto">{person.nickname}</b><small>{person.handle ? '@' + person.handle + ' · ' : ''}{label}</small></span></div>
      <p>O AltAmino vai enviar um convite para uma conversa privada. Você pode escrever a primeira mensagem depois.</p>
      {error && <Failure message={error}/>}
      <div className="aa-form-buttons">
        <button className="aa-pill" disabled={!!busy} onClick={() => { fail(''); pick(undefined); }}><ArrowLeft size={16}/>Voltar</button>
        <button className="aa-pill aa-primary" disabled={!!busy} onClick={() => void open(person, true)}>
          {busy ? <Spinner/> : <UserPlus size={16}/>}Enviar convite</button>
      </div>
    </> : <>
      <h2>Nova conversa</h2>
      <form className="aa-form" onSubmit={find}>
        <label>Onde buscar
          <select disabled={!!busy} value={ndcId} onChange={e => { choose(Number(e.target.value)); search(''); fail(''); }}>
            <option value={0}>AltAmino global</option>
            {communities.map(c => <option value={c.ndcId} key={c.ndcId}>{c.name}</option>)}
          </select>
        </label>
        <label>Encontrar uma pessoa
          <span className="aa-find-person"><input disabled={!!busy} type="search" value={query} maxLength={80}
            onChange={e => { setQuery(e.target.value); search(''); fail(''); }} autoComplete="off"
            placeholder={ndcId ? 'Apelido na comunidade' : 'Apelido ou ID do AltAmino'}/>
            <button type="submit" aria-label="Procurar pessoa" className="aa-icon aa-primary" disabled={!query.trim() || !!busy}><Search size={19}/></button>
          </span>
        </label>
      </form>
      {error && <Failure message={error}/>}
      {term ? <SearchResults term={term} scope={ndcId} busy={busy} select={p => void open(p)}/>
        : <div className="aa-direct-hint"><MessageCircle size={19}/>Escolha um perfil para abrir uma conversa existente ou confirmar um convite.</div>}
      <button className="aa-pill aa-block" onClick={byLink} disabled={!!busy}><Link2 size={18}/>Abrir chat por link</button>
    </>}
  </Dialog>;
}
