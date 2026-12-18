import { direct } from './runtime';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronRight, Film, MessageCircle, RefreshCw, Users, X } from 'lucide-react';
import { api } from './api';
import { ApkIcon, NativeAvatar } from './NativePresentation';
import { Coins } from './BrandIcons';
import { Badge, MemberButton, Portrait } from './forum/Members';
import { Avatar, Dialog, Failure, More, Spinner, useForum, usePages, useRemote } from './forum/shared';
import { count, describe, type Person } from './forum/model';
import type { Chat, Community } from './types';

type Room = { chat: Chat; ndcId: number; title: string };
type People = { people: Person[]; more: boolean; next: number };
const chatUrl = (chat: Chat) => '/chats/' + encodeURIComponent(chat.threadId);

function RoomPeople({ room, invite, participants = [] }: { room: Room; invite?: boolean; participants?: string[] }) {
  const { profile } = useForum();
  const [target, choose] = useState<{ person: Person; start: number }>();
  const [invited, mark] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const { chat, ndcId } = room;
  const page = usePages<People>(chatUrl(chat) + '/members?ndcId=' + ndcId);
  const seen = new Set<string>();
  const entries = page.pages.flatMap((batch, i) => batch.people.map(person => ({
    person, start: i ? page.pages[i - 1].next : 0,
  }))).filter(({ person: p }) => {
    if (!p.uid || seen.has(p.uid) || (invite && p.uid === profile?.uid)) return false;
    seen.add(p.uid); return true;
  });
  async function send() {
    if (!target?.person.uid || busy) return;
    const uid = target.person.uid;
    wait(true); warn('');
    try {
      const data = await api<{ sent: boolean }>(chatUrl(chat) + '/invite', {
        method: 'POST', body: { ndcId, uid, start: target.start, confirm: true },
      });
      if (data.sent) { mark(prev => [...prev, uid]); choose(undefined); }
      else warn('Não foi possível confirmar o convite.');
    } catch (e) { warn(describe(e)); }
    finally { wait(false); }
  }
  return <div className="aa-room-members">
    <div className="aa-room-subtitle">
      <h3>{invite ? 'Pessoas da conversa' : 'Participantes'}</h3>
      <button className="aa-icon" onClick={page.retry} title="Atualizar participantes" aria-label="Atualizar participantes" disabled={page.loading}><RefreshCw size={15}/></button>
    </div>
    {page.error && <Failure message={page.error} retry={page.retry}/>}
    {page.loading ? <Spinner/> : !page.error && !entries.length && <p>Nenhum participante disponível nesta página.</p>}
    {entries.map(row => {
      const p = row.person, present = participants.includes(p.uid!), sent = invited.includes(p.uid!);
      const role = p.uid === chat.uid ? 'Anfitrião' : chat.extensions?.coHost?.includes(p.uid!) ? 'Coanfitrião' : p.rank;
      const content = <><Portrait person={p} size={36}/><span><bdi>{p.nickname}</bdi>
        {role && <small>{role}</small>}</span><Badge person={p}/></>;
      return invite ? <button type="button" className="aa-room-row aa-room-invitation" key={p.uid}
        onClick={() => { warn(''); choose(row); }} disabled={present || sent}>
        {content}<span>{present ? 'Na chamada' : sent ? 'Convidado' : 'Convidar'}</span>
      </button> : <MemberButton key={p.uid} person={p} className="aa-room-row">{content}<ChevronRight size={15}/></MemberButton>;
    })}
    {page.last?.more && <More busy={page.busy} error={page.failure} onClick={() => void page.more('start=' + page.last!.next)}>Mais participantes</More>}
    {target && <Dialog label="Confirmar convite" close={() => choose(undefined)} locked={busy}>
      <h2>Convidar para a chamada?</h2>
      <p>O AltAmino vai chamar <bdi>{target.person.nickname}</bdi> para a sala de <bdi>{room.title}</bdi>.</p>
      {error && <Failure message={error}/>}
      <div className="aa-form-buttons">
        <button className="aa-pill" disabled={busy} onClick={() => choose(undefined)}>Cancelar</button>
        <button className="aa-pill aa-primary" disabled={busy || participants.includes(target.person.uid!)} onClick={() => void send()}>
          {busy ? <Spinner/> : <ApkIcon name="ic_rtc_invite"/>}Enviar convite</button>
      </div>
    </Dialog>}
  </div>;
}

export function InviteMembers({ room, participants, close }: { room: Room; participants: string[]; close: () => void }) {
  return createPortal(<Dialog label="Convidar membro" className="aa-invite" close={close}>
    <h2>Convidar membro</h2><p dir="auto">{room.title}</p>
    <RoomPeople room={room} participants={participants} invite/>
  </Dialog>, document.body);
}

export function RoomDetails({ room, community, icon, close, wide, inCall, invite, projection }: {
  room: Room; community?: Community; icon?: string; close: () => void; wide: boolean;
  inCall: boolean; invite: () => void; projection: () => void;
}) {
  const { shop } = useForum();
  const { chat, ndcId, title } = room;
  const name = community?.name || (ndcId ? 'Comunidade' : 'AltAmino global');
  const body = <>
    <header className="aa-room-heading"><h2>Sobre a conversa</h2>
      {wide && <button className="aa-icon" aria-label="Fechar detalhes" onClick={close}><X size={18}/></button>}
    </header>
    <div className="aa-room-cover">
      <NativeAvatar name={title} url={icon}/>
      <h2 dir="auto">{title}</h2><span>{name}</span>
      {!!chat.membersCount && <small><Users size={14}/>{count(chat.membersCount)} {chat.membersCount === 1 ? 'pessoa' : 'pessoas'}</small>}
    </div>
    {chat.extensions?.announcement && <div className="aa-room-blurb"><h3>Aviso</h3><p dir="auto">{chat.extensions.announcement}</p></div>}
    {chat.content && <div className="aa-room-blurb"><h3>Descrição</h3><p dir="auto">{chat.content}</p></div>}
    <div className="aa-room-shortcuts">
      <button onClick={() => {
        if (!wide) close();
        shop({ space: community || { ndcId, name }, chat: { threadId: chat.threadId, title }, page: 'bubbles', collection: true });
      }}><MessageCircle size={17}/>Balão desta conversa<ChevronRight size={15}/></button>
      {inCall ? <button onClick={() => { if (!wide) close(); invite(); }}>
        <ApkIcon name="ic_rtc_invite"/>Convidar para a chamada<ChevronRight size={15}/></button> :
        !direct && !chat.extensions?.channelType && <button onClick={() => { if (!wide) close(); projection(); }}>
          <Film size={17}/>Sala de projeção<ChevronRight size={15}/></button>}
    </div>
    <RoomPeople room={room}/>
  </>;
  return wide ? <aside className="aa-room-panel" aria-label="Sobre a conversa">{body}</aside> :
    createPortal(<Dialog className="aa-room-dialog" label="Sobre a conversa" close={close}>{body}</Dialog>, document.body);
}

type Options = { host: Person; balance: number; options: number[] };
type Quote = { host: Person; coins: number; balance: number; confirmation: string };
const amount = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export function TipDialog({ room, close }: { room: Room; close: () => void }) {
  const { shop } = useForum();
  const { chat, ndcId } = room;
  const path = chatUrl(chat) + '/tip';
  const details = useRemote<Options>(path + '?ndcId=' + ndcId);
  const [value, setValue] = useState('');
  const [quote, review] = useState<Quote>();
  const [sent, done] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [uncertain, check] = useState(false);
  const data = details.data;
  const coins = Number(value);
  const valid = !!data && Number.isInteger(coins) && coins >= 1 && coins <= 500 && coins <= data.balance;
  async function submit() {
    if (busy || sent || !valid || uncertain || !data) return;
    wait(true); warn('');
    try {
      if (!quote) {
        review(await api<Quote>(path + '/preview', { method: 'POST', body: { ndcId, uid: data.host.uid, coins } }));
      } else {
        const answer = await api<{ sent: boolean }>(path, {
          method: 'POST', body: { ndcId, confirmation: quote.confirmation, coins: quote.coins, uid: quote.host.uid },
        });
        if (answer.sent) done(true);
        else throw new Error('O serviço não confirmou o envio.');
      }
    } catch (e) {
      if (quote) check(true);
      warn(describe(e));
    } finally { wait(false); }
  }
  return createPortal(<Dialog className="aa-tip" label="Amino Coins" close={close} locked={busy}>
    <h2><Coins size={30}/>{sent ? 'Moedas enviadas' : quote ? 'Confirmar envio' : 'Amino Coins'}</h2>
    {details.loading && <Spinner/>}
    {details.error && <Failure message={details.error} retry={details.retry}/>}
    {data && <>
      <div className="aa-tip-host"><Avatar src={data.host.icon} name={data.host.nickname} size={42}/>
        <span><bdi>{data.host.nickname}</bdi><small>Anfitrião de {room.title}</small></span></div>
      {sent && quote ? <p role="status"><Check size={16}/> Você enviou {amount(quote.coins)} {quote.coins === 1 ? 'moeda' : 'moedas'}.</p> :
        quote ? <>
          <div className="aa-tip-preview">
            <span>Saldo atual<b>{amount(quote.balance)}</b></span>
            <span>Total a enviar<b><Coins size={18}/>{amount(quote.coins)}</b></span>
            <span>Saldo após o envio<b>{amount(quote.balance - quote.coins)}</b></span>
          </div>
          <p>O envio usa suas Amino Coins e não pode ser desfeito.</p>
        </> : <div className="aa-form">
          <p>Escolha quanto enviar ao anfitrião. Seu saldo é de <strong>{amount(data.balance)}</strong> Amino Coins.</p>
          {!!data.options.length && <div className="aa-tip-options">{data.options.map(n =>
            <button className="aa-pill" key={n} aria-pressed={Number(value) === n} disabled={busy || n > data.balance} onClick={() => setValue(String(n))}>
              <Coins size={19}/>{n}</button>)}</div>}
          <label>Quantidade de moedas<input type="number" min="1" max="500" step="1" inputMode="numeric" placeholder="De 1 a 500"
            value={value} onChange={e => setValue(e.target.value)} disabled={busy}/></label>
          {value && !valid && <small>{coins > data.balance ? 'Saldo insuficiente.' : 'Informe um número inteiro de 1 a 500.'}</small>}
        </div>}
      {error && <Failure message={error}/>}
      <div className="aa-form-buttons">
        {quote && !sent && !uncertain && <button className="aa-pill" disabled={busy} onClick={() => { review(undefined); warn(''); }}><ArrowLeft size={16}/>Alterar</button>}
        {sent || uncertain ? <button className="aa-pill" onClick={close}>Fechar</button> :
          <button className="aa-pill aa-primary" disabled={!valid || busy} onClick={() => void submit()}>
            {busy && <Spinner/>}{quote ? 'Enviar ' + amount(quote.coins) + (quote.coins === 1 ? ' moeda' : ' moedas') : 'Revisar envio'}</button>}
      </div>
    </>}
    <button className="aa-link" disabled={busy} onClick={() => { close(); shop({ page: 'wallet' }); }}>Abrir minha carteira</button>
  </Dialog>, document.body);
}
