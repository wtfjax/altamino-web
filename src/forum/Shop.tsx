import { canSignIn } from '../runtime';
import { useEffect, useRef, useState } from 'react';
import { Coins, Store } from '../BrandIcons';
import { BadgeCheck, ChevronDown, CircleUserRound, Globe, History, MessageCircle, RefreshCw, Wallet, X } from 'lucide-react';
import { type ShopTarget, type Space } from './model';
import { Avatar, Dialog, Empty, Failure, Loading, More, Spinner, useForum, usePages, useRemote } from './shared';
import { Art, Price, ShopItem, coins, units, type Market, type StoreItem } from './ShopItem';
import './shop.css';

type ShopPage = NonNullable<ShopTarget['page']>;
type ShopProps = { target: ShopTarget; close: () => void; applied: () => void };
type Entries = { items: StoreItem[]; active?: string | null; next: number; more: boolean };
type Movement = { title: string; note: string; date?: string; amount: number };
const globalSpace: Market['space'] = { ndcId: 0, name: 'AltAmino global' };
const tabs = [
  { key: 'frames', label: 'Molduras', Icon: CircleUserRound },
  { key: 'bubbles', label: 'Balões', Icon: MessageCircle },
  { key: 'wallet', label: 'Carteira', Icon: Wallet },
] as const;

function SignIn({ wallet }: { wallet?: boolean }) {
  const { login } = useForum();
  return <Empty title={wallet ? 'Sua carteira' : 'Sua coleção'} icon={wallet ? <Wallet size={32}/> : <Store size={32}/>}>
    <p>{wallet ? 'Entre para consultar seu saldo e o extrato de Amino Coins.' : 'Entre para usar as suas molduras e os seus balões de chat.'}</p>
    <button className="aa-pill aa-primary" onClick={() => login()}>{canSignIn ? 'Entrar na conta' : 'Como usar minha conta'}</button>
  </Empty>;
}

function Ledger({ revision }: { revision: number }) {
  const result = usePages<{ movements: Movement[]; more: boolean; next: number }>('/wallet/history', revision);
  if (result.loading) return <Loading type="list"/>;
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  const rows = result.pages.flatMap(p => p.movements);
  return <div className="aa-ledger">
    <h3><History size={18}/>Extrato</h3>
    {!rows.length && <p className="aa-hint">Nenhuma movimentação registrada.</p>}
    {rows.map((row, i) => <div className="aa-movement" key={i}>
      <div><b dir="auto">{row.title}</b>
        {row.note && <small dir="auto">{row.note}</small>}
        {row.date && <time dateTime={row.date}>{new Date(row.date).toLocaleString('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })}</time>}
      </div>
      <strong className={row.amount > 0 ? 'aa-credit' : ''}>{row.amount > 0 && '+'}{coins(row.amount)}<Coins size={16}/></strong>
    </div>)}
    {result.last?.more && <More busy={result.busy} error={result.failure}
      onClick={() => void result.more('start=' + result.last!.next)}>Movimentações anteriores</More>}
  </div>;
}

function Grid({ market, revision, pick, browse }: {
  market: Market; revision: number; pick: (item: StoreItem) => void; browse: () => void;
}) {
  const { profile } = useForum();
  const { url, collection, chat, kind, space } = market;
  const path = url + (collection ? '/mine' + (chat ? '?threadId=' + encodeURIComponent(chat.threadId) : '') : '');
  const result = usePages<Entries>(path, (profile?.uid || 'guest') + ':' + revision);
  if (result.loading) return <Loading type="list"/>;
  if (result.error) return <Failure message={result.error} retry={result.retry}/>;
  const items = [...new Map(result.pages.flatMap(p => p.items).map(i => [i.id, i])).values()];
  const frame = kind === 'frames';
  const reset: StoreItem = { id: '', name: frame ? 'Sem moldura' : 'Balão padrão', price: 0, start: 0, owned: true,
    active: !frame && result.data?.active === null };
  const resettable = collection && (space.ndcId || chat) && (items.length || result.data?.active);
  if (!items.length && !result.last?.more && !resettable) {
    return <Empty title={collection ? (frame ? 'Você ainda não tem molduras' : 'Você ainda não tem balões') : 'Sem itens nesta categoria'}>
      {collection && <button className="aa-pill" onClick={browse}>Explorar a loja</button>}
    </Empty>;
  }
  return <>
    <div className="aa-store-grid">
      {(resettable ? [reset, ...items] : items).map(item =>
        <button type="button" key={item.id} className="aa-product-card" onClick={() => pick(item)}>
          <Art item={item} kind={kind}/>
          <b dir="auto" title={item.name}>{item.name}</b>
          {item.id || item.active ? <Price item={item} chat={!!chat && !collection}/> : <span>Restaurar</span>}
          {!collection && !item.owned && item.plusPrice !== undefined && <span className="aa-plus-mark" title={'Preço Amino+ · ' + units(item.plusPrice)}>A+</span>}
        </button>)}
    </div>
    {result.last?.more && <More busy={result.busy} error={result.failure} onClick={() => void result.more('start=' + result.last!.next)}>Mostrar mais itens</More>}
  </>;
}

export default function Shop({ target, close, applied }: ShopProps) {
  const { profile, joined } = useForum();
  const [ndcId, choose] = useState(target.space?.ndcId ?? 0);
  const [section, view] = useState<ShopPage>(target.page || 'frames');
  const [collection, mine] = useState(!!target.collection);
  const [selected, select] = useState<StoreItem>();
  const [revision, refresh] = useState(0);
  const [message, notice] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const dropdown = useRef<HTMLSelectElement>(null);
  const wallet = useRemote<{ balance: number }>(profile ? '/wallet' : null, revision);
  const location = useRemote<{ community: Space }>(ndcId ? '/spaces/' + ndcId : null, profile?.uid);
  const names = new Map<number, Market['space']>();
  names.set(0, globalSpace);
  if (target.space && target.space.ndcId) names.set(target.space.ndcId, target.space);
  for (const c of joined) names.set(c.ndcId, c);
  if (location.data) names.set(ndcId, location.data.community);
  const space = names.get(ndcId) || globalSpace;
  const member = !ndcId || !!space.joined || joined.some(c => c.ndcId === ndcId) || !!target.chat;
  const chat = section === 'bubbles' ? target.chat : undefined;
  const market: Market | null = section === 'wallet' ? null : {
    collection, space, member, kind: section, url: '/shop/' + ndcId + '/' + section, chat,
  };
  useEffect(() => { list.current?.scrollTo(0, 0); }, [section, collection, ndcId, revision]);
  function updated(text: string, changed: boolean) {
    select(undefined); notice(text); mine(true); refresh(n => n + 1);
    if (changed) applied();
  }
  function change(next: ShopPage) { view(next); notice(''); select(undefined); }
  function changeSpace() {
    select(undefined);
    const first = joined[0]?.ndcId;
    if (first) choose(first);
    else { choose(0); notice('Participe de uma comunidade para personalizar o seu perfil e as suas conversas.'); }
    requestAnimationFrame(() => dropdown.current?.focus());
  }
  return <Dialog className="aa-shop" label="Loja do AltAmino" close={close}>
    <header className="aa-shop-top">
      <div className="aa-shop-title">
        <h2><Store size={24}/>Loja</h2>
        <button className="aa-wallet-link" title="Minha carteira" aria-label="Minha carteira" onClick={() => change('wallet')}>
          <Coins size={18}/>{wallet.loading ? <Spinner/> : wallet.data ? coins(wallet.data.balance) : 'Amino Coins'}
        </button>
      </div>
      <nav className="aa-shop-tabs" aria-label="Seções da loja">
        {tabs.map(({ key, label, Icon }) => target.chat && key === 'frames' ? null :
          <button key={key} aria-current={key === section ? 'page' : undefined} onClick={() => change(key)}><Icon size={18}/>{label}</button>)}
      </nav>
    </header>
    <div ref={list} className="aa-shop-scroll">
      {message && <div className="aa-shop-success" role="status"><BadgeCheck size={20}/><span>{message}</span>
        <button className="aa-icon" aria-label="Dispensar" onClick={() => notice('')}><X size={15}/></button></div>}
      {market ? <>
        <div className="aa-shop-tools">
          {chat ? <div className="aa-shop-room"><MessageCircle size={17}/><bdi>{chat.title || 'Esta conversa'}</bdi></div> :
            <label className="aa-shop-scope">
              {space.icon ? <Avatar name={space.name} src={space.icon} size={24}/> : <Globe size={18}/>}
              <select ref={dropdown} aria-label="Comunidade da loja" value={ndcId} onChange={e => { choose(Number(e.target.value)); notice(''); }}>
                {[...names.values()].map(c => <option key={c.ndcId} value={c.ndcId}>{c.name}</option>)}
              </select><ChevronDown size={16}/>
            </label>}
          <div className="aa-shop-switch">
            <button aria-pressed={!collection} onClick={() => { mine(false); notice(''); }}>Catálogo</button>
            <button aria-pressed={collection} onClick={() => { mine(true); notice(''); }}>Meus itens</button>
          </div>
        </div>
        {collection && !profile ? <SignIn/> : collection && !member && !location.loading ?
          <Empty title="Escolha uma das suas comunidades">
            <p>Suas molduras e balões também ficam na coleção global.</p>
            <button className="aa-pill" onClick={() => choose(0)}>Ver coleção global</button>
          </Empty> : <>
            {collection && !ndcId && !chat && <p className="aa-shop-help">Selecione uma comunidade acima para aplicar seus itens.</p>}
            <Grid market={market} revision={revision} pick={select} browse={() => mine(false)}/>
          </>}
        {selected && <ShopItem item={selected} market={market} close={() => select(undefined)} done={updated} changeSpace={changeSpace}/>}
      </> : !profile ? <SignIn wallet/> : <>
        <div className="aa-wallet-card">
          <div><Coins size={18}/>Saldo em Amino Coins
            <button className="aa-icon" aria-label="Atualizar saldo e extrato" disabled={wallet.loading} onClick={() => refresh(n => n + 1)}><RefreshCw size={17}/></button>
          </div>
          {wallet.loading ? <Spinner/> : wallet.data ? <strong>{coins(wallet.data.balance)}</strong> : <span>Saldo indisponível</span>}
          <p>O saldo da sua conta vale para todas as comunidades.</p>
        </div>
        {wallet.error && <Failure message={wallet.error} retry={wallet.retry}/>}
        <Ledger revision={revision}/>
      </>}
    </div>
  </Dialog>;
}
