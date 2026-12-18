import { artwork } from '../runtime';
import { useArt } from '../useArt';
import { useState } from 'react';
import { count, type Person } from './model';
import { Avatar } from './shared';

export function Portrait({ person, size = 34 }: { person: Person; size?: number }) {
  const [missing, hide] = useState<string[]>([]);
  const preview = useArt(person.frame?.preview);
  const frame = [preview, person.frame?.icon].find(src => src && !missing.includes(src));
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
    src={artwork('/apk/ranking_badge_' + (large ? 'large' : 'small') + '_lvl' + level + '.png')} alt={'Nível ' + level}/>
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
