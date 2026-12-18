import { useState, type ReactNode } from 'react';
import { Award, Check, Sparkles } from 'lucide-react';
import { count, type Person, type Space } from './model';
import { Avatar, Dialog, Failure, Spinner, useForum, useRemote } from './shared';

export function Portrait({ person, size = 34 }: { person: Person; size?: number }) {
  const [missing, hide] = useState<string[]>([]);
  const frame = [person.frame?.preview, person.frame?.icon].find(src => src && !missing.includes(src));
  const photo = <Avatar src={person.icon} name={person.nickname} size={size}/>;
  return !frame ? photo : <span className="aa-portrait" aria-hidden="true">
    {photo}<img className="aa-frame" src={frame} referrerPolicy="no-referrer" alt="" loading="lazy" decoding="async" onError={() => hide(a => [...a, frame])}/>
  </span>;
}

export function Badge({ person, large }: { person: Pick<Person, 'level' | 'rank' | 'rep'>; large?: boolean }) {
  const { level, rank, rep } = person;
  if (!level) return null;
  const label = ['Nível ' + level, rank, rep !== undefined ? count(rep) + ' REP' : ''].filter(Boolean).join(' · ');
  return level <= 20 ? <img className={'aa-level' + (large ? ' aa-level-big' : '')} title={label}
    src={'/apk/ranking_badge_' + (large ? 'large' : 'small') + '_lvl' + level + '.png'} alt={'Nível ' + level}/>
    : <span className="aa-level-number" title={label}>Nv. {level}</span>;
}

export function Identity({ person: p }: { person: Person }) {
  const progress = p.next !== undefined && p.floor !== undefined && p.rep !== undefined && p.next > p.rep && p.rep >= p.floor;
  return <div className="aa-identity">
    <Portrait person={p} size={66}/>
    <div>
      <h3 dir="auto">{p.nickname}</h3>
      {!!p.level && <div className="aa-rank-name"><Badge person={p} large/>
        <span>{p.rank || ('Nível ' + p.level)}{p.rep !== undefined && <small>{count(p.rep)} REP</small>}</span>
      </div>}
    </div>
    {progress && <div className="aa-reputation">
      <progress max={p.next! - p.floor!} value={p.rep! - p.floor!} aria-label="Progresso para o próximo nível"/>
      <small>{p.next! - p.rep! === 1 ? 'Falta' : 'Faltam'} {count(p.next! - p.rep!)} REP para o nível {p.level! + 1}</small>
    </div>}
  </div>;
}

export function MemberButton({ person, className = '', children }: { person: Person; className?: string; children: ReactNode }) {
  const [open, show] = useState(false);
  return <>
    <button type="button" className={'aa-person ' + className} title={person.nickname}
      onClick={() => show(true)}>{children}</button>
    {open && <Dialog label="Perfil na comunidade" className="aa-member-sheet" close={() => show(false)}>
      <h2>Perfil na comunidade</h2><Identity person={person}/>
      {person.frame?.name && <div className="aa-frame-caption"><Sparkles size={17}/>Moldura · {person.frame.name}</div>}
    </Dialog>}
  </>;
}

export function Levels({ space }: { space: Space }) {
  const { isMember, visualRevision } = useForum();
  const [open, show] = useState(false);
  const levels = space.home?.levels;
  const mine = useRemote<{ person: Person }>(levels && isMember(space) ? '/spaces/' + space.ndcId + '/me' : null, visualRevision);
  const me = mine.data?.person;
  if (!levels || (!levels.length && !me?.level)) return null;
  return <>
    <button type="button" className="aa-space-info aa-levels-link" onClick={() => show(true)}
      aria-label="Níveis da comunidade" title="Níveis da comunidade">
      {me?.level ? <><Badge person={me}/>{me.rank || 'Meu nível'}</> : <><Award size={16}/>Níveis</>}
    </button>
    {open && <Dialog className="aa-levels" label="Níveis da comunidade" close={() => show(false)}>
      <h2>Níveis da comunidade</h2>
      <p dir="auto">{space.name}</p>
      {mine.loading ? <Spinner/> : mine.error ? <Failure message={mine.error} retry={mine.retry}/> : me && <Identity person={me}/>}
      {levels.length > 0 && <div className="aa-level-table">
        <header><span>Nível</span><span>Reputação</span></header>
        {levels.map(row => <div key={row.level} aria-current={me?.level === row.level ? 'step' : undefined}>
          <Badge person={{ level: row.level, rank: row.title }} large/>
          <bdi>{row.title || 'Nível ' + row.level}</bdi>
          {me?.level === row.level && <Check size={17} aria-label="Seu nível"/>}
          <span>{count(row.rep)} REP</span>
        </div>)}
      </div>}
    </Dialog>}
  </>;
}
