import { useState, type ReactNode } from 'react';
import { Award, Check } from 'lucide-react';
import { count, type Person, type Space } from './model';
import { Dialog, Failure, Spinner, useForum, useRemote } from './shared';

import { Badge, Identity } from './Identity';
import { ProfileSheet } from './Profile';
export { Badge, Identity, Portrait } from './Identity';

export function MemberButton({ person, className = '', children }: { person: Person; className?: string; children: ReactNode }) {
  const [open, show] = useState(false);
  return <>
    <button type="button" className={'aa-person ' + className} title={'Ver perfil de ' + person.nickname} aria-label={'Ver perfil de ' + person.nickname}
      onClick={() => show(true)}>{children}</button>
    {open && <ProfileSheet person={person} close={() => show(false)}/>}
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
