import { artwork, canSignIn } from '../runtime';
import { useArt } from '../useArt';
import { useState, type ReactNode } from 'react';
import { Coins } from '../BrandIcons';
import { ArrowLeft, Check, CircleUserRound, MessagesSquare, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../api';
import { NativeAvatar, NativeBubble } from '../NativePresentation';
import { describe, type Person, type ShopTarget } from './model';
import { Avatar, Dialog, Failure, Spinner, useForum, useRemote } from './shared';

export type Kind = 'frames' | 'bubbles';
export type StoreItem = {
  id: string; name: string; start: number; image?: string; resourceUrl?: string;
  preview?: string; config?: Record<string, unknown>;
  price: number | null; plusPrice?: number; membership?: boolean; duration?: number;
  expires?: string | null; owned: boolean; active: boolean;
};
export type Market = {
  kind: Kind; space: NonNullable<ShopTarget['space']>; chat?: ShopTarget['chat']; member: boolean;
  url: string; collection: boolean;
};
type Quote = { confirmId: string; item: StoreItem; total: number; balance: number };
type Chosen = {
  item: StoreItem; market: Market; close: () => void;
  done: (message: string, applied: boolean) => void;
  changeSpace: () => void;
};

const money = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export const coins = (amount: number) => money.format(amount);
export const units = (amount: number) => coins(amount) + (amount === 1 ? ' moeda' : ' moedas');
const lifetime = (n?: number) => {
  if (!n) return 'Sem prazo de validade';
  for (const [size, unit] of [[86400, 'dia'], [3600, 'hora'], [60, 'minuto'], [1, 'segundo']] as const) {
    if (n % size === 0) return 'Válido por ' + (n / size) + ' ' + unit + (n === size ? '' : 's');
  }
};
const expiry = (item: StoreItem) => item.expires ? 'Expira em ' + new Date(item.expires).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  : item.owned ? 'Sem prazo de validade' : lifetime(item.duration);

export function Price({ item, chat }: { item: StoreItem; chat?: boolean }) {
  if (item.active && !chat) return <span className="aa-in-use"><Check size={15}/>Em uso</span>;
  if (item.owned) return <span className="aa-owned"><Check size={15}/>Na coleção</span>;
  if (item.price === null) return <span>Indisponível</span>;
  if (item.membership) return <span className="aa-plus">Amino+</span>;
  return item.price === 0 ? <span>Grátis</span> : <span className="aa-price"><Coins size={16}/>{coins(item.price)}</span>;
}

export function Art({ kind, item, large = false, local }: { kind: Kind; item: StoreItem; large?: boolean; local?: Person }) {
  const { profile } = useForum();
  const avatar = local || profile;
  const [broken, hide] = useState<string[]>([]);
  const frame = kind === 'frames';
  const native = large && item.resourceUrl && profile && !item.preview;
  const preview = useArt(!large && frame && item.image && !broken.includes(item.image) ? undefined : item.preview);
  const sources = frame && !large ? [item.image, preview] : [preview, item.image];
  const image = sources.find(src => src && !broken.includes(src));
  const art = image && <img alt="" src={image} referrerPolicy="no-referrer" decoding="async"
    loading={large ? 'eager' : 'lazy'} onError={() => hide(old => [...old, image])}/>;
  return <div className={'aa-item-art ' + (frame ? 'aa-frame-art' : 'aa-bubble-art') + (large ? ' aa-large-art' : '')}>
    {native && frame && profile && avatar && <NativeAvatar name={avatar.nickname} url={avatar.icon} profile={{ ...profile, icon: avatar.icon, avatarFrame: { resourceUrl: item.resourceUrl } }}/>}
    {large && !frame && (native || item.preview) && <NativeBubble own preview={item.preview}
      resource={{ resourceUrl: native ? item.resourceUrl : undefined, config: item.config }}>Oi, tudo bem?</NativeBubble>}
    {large && frame ? <span className="aa-try-frame">
      <Avatar name={avatar?.nickname || 'AltAmino'} src={avatar ? avatar.icon : artwork('/altamino-oficial-pt.png')} size={88}/>{art}
    </span> : art || (frame ? <CircleUserRound size={54}/> : <MessagesSquare size={54}/>)}
  </div>;
}

function Cost({ quote }: { quote: Quote }) {
  const { balance, total, item } = quote;
  return <div className="aa-quote">
    <div><span>Saldo atual</span><b>{units(balance)}</b></div>
    {total !== item.price && <div><span>Preço sem Amino+</span><s>{units(item.price!)}</s></div>}
    <div><span>Total{total !== item.price && ' com Amino+'}</span><b>{units(total)}</b></div>
    <div className="aa-final-balance">{total > balance && total > 0 ? <>
      <span>Saldo insuficiente</span><b>Faltam {units(total - balance)}</b>
    </> : <><span>Após a compra</span><b>{units(balance - total)}</b></>}</div>
  </div>;
}

export function ShopItem({ item, market, close, done, changeSpace }: Chosen) {
  const { profile, login, visualRevision } = useForum();
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  const [quote, review] = useState<Quote>();
  const [confirmed, accept] = useState(false);
  const { url, space, kind, chat, member, collection } = market;
  const frame = kind === 'frames';
  const local = useRemote<{ person: Person }>(frame && member && profile && space.ndcId ?
    '/spaces/' + space.ndcId + '/me' : null, visualRevision);
  const current = quote?.item || item;
  const reset = !item.id;
  const active = item.active && (!chat || collection);
  const canApply = space.ndcId > 0 || !!chat;
  const everyone = !chat && !frame;
  async function purchase() {
    if (busy) return;
    lock(true); warn('');
    try {
      if (!quote) {
        review(await api<Quote>(url + '/quote', { method: 'POST', body: { id: item.id, start: item.start } }));
      } else {
        const result = await api<{ item: StoreItem }>(url + '/purchase', { method: 'POST',
          body: { confirm: true, id: item.id, confirmId: quote.confirmId, total: quote.total } });
        done(result.item.name + ' está na sua coleção.', false);
      }
    } catch (e) { warn(describe(e)); review(undefined); }
    finally { lock(false); }
  }
  async function apply() {
    if (busy || (everyone && !confirmed)) return;
    lock(true); warn('');
    try {
      await api(url + '/apply', { method: 'POST', body: { id: item.id || null, confirm: true,
        target: frame ? 'profile' : chat ? 'chat' : 'community', threadId: chat?.threadId } });
      done((frame ? 'Moldura atualizada' : 'Balão atualizado') + (chat ? ' nesta conversa.' : ' em ' + space.name + '.'), true);
    } catch (e) { warn(describe(e)); }
    finally { lock(false); }
  }
  let action: ReactNode;
  const submit = (title: string, click: () => void, disabled = false) =>
    <button className="aa-pill aa-primary aa-block" disabled={busy || disabled} onClick={click}>{busy && <Spinner/>}{title}</button>;
  if (!profile) action = submit(canSignIn ? 'Entrar na conta' : 'Como usar minha conta', () => { close(); login(); });
  else if (!member || (item.owned && !canApply)) action = <>
    <p>Escolha uma das suas comunidades para usar este item.</p>{submit('Selecionar comunidade', changeSpace)}
  </>;
  else if (item.owned) action = <>
    <p className="aa-apply-where">{chat ? <>Somente em <bdi>{chat.title || 'esta conversa'}</bdi>.</> :
      frame ? <>A moldura muda só no seu perfil de <bdi>{space.name}</bdi>.</> :
        <>O balão vale para todas as suas conversas em <bdi>{space.name}</bdi>.</>}</p>
    {active && !everyone ? <strong className="aa-current"><Check size={18}/>Em uso</strong> : <>
      {everyone && <label className="aa-all-warning">
        <input type="checkbox" checked={confirmed} disabled={busy} onChange={e => accept(e.target.checked)}/>
        <span>Substituir também os balões que escolhi para chats individuais desta comunidade.</span>
      </label>}
      {submit(reset ? (frame ? 'Remover moldura' : 'Restaurar balão padrão') :
        frame ? 'Aplicar moldura' : chat ? 'Aplicar nesta conversa' : 'Aplicar em todos os chats', apply, everyone && !confirmed)}
    </>}
  </>;
  else if (quote) action = <>
    <Cost quote={quote}/>
    {quote.balance < quote.total && quote.total > 0 ? <p>Você precisa de mais moedas para concluir.</p> :
      submit(quote.total ? 'Confirmar compra por ' + units(quote.total) : 'Adicionar grátis à coleção', purchase)}
    <button className="aa-link aa-back-quote" disabled={busy} onClick={() => review(undefined)}><ArrowLeft size={16}/>Voltar sem comprar</button>
  </>;
  else if (item.price !== null) action = submit(item.price === 0 ? 'Revisar aquisição' : 'Revisar compra', purchase);
  return <Dialog label={quote ? 'Confirmar compra' : item.name} className="aa-product" close={close} locked={busy}>
    <div className="aa-shop-eyebrow">{quote ? <><ShieldCheck size={18}/>Conferir compra</> :
      <><Sparkles size={17}/>{frame ? 'Moldura' : 'Balão de chat'}</>}</div>
    <Art kind={kind} item={current} large local={local.data?.person}/>
    <div className="aa-product-title">
      <h2 dir="auto">{current.name}</h2>
      {!reset && <small>{expiry(current)}</small>}
      {!quote && !current.owned && <div className="aa-prices">
        <Price item={current}/>{current.plusPrice !== undefined && <span className="aa-plus">Amino+ · {units(current.plusPrice)}</span>}
      </div>}
      {!current.owned && <small dir="auto">{space.name} · {frame ? 'Moldura de perfil' : 'Balão de chat'}</small>}
    </div>
    {error && <Failure message={error}/>}
    {action}
  </Dialog>;
}
