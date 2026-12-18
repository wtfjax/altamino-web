import { ApkIcon, NativeAvatar } from './NativePresentation';
import { nativeCallRoster } from './call-roster.js';
import type { ChannelUser, Profile } from './types';

export default function NativeCallHeader({ users, organizer, speakingIds, mutedIds, connected, error, onControls, onAudio, onReconnect, onProfile, onInvite }: {
  users: ChannelUser[]; organizer?: Profile; speakingIds: string[]; connected: boolean; error: string;
  mutedIds?: string[]; onProfile?: (person: Profile) => void; onInvite?: () => void;
  onControls: () => void; onAudio: () => void; onReconnect: () => void;
}) {
  const roster = nativeCallRoster(users, organizer, speakingIds, mutedIds);
  function portrait(profile: Profile | undefined, size: 'host' | 'audience' | 'presenter', voice: boolean, off: boolean) {
    const name = profile?.nickname || 'Participante';
    const muted = connected && off, speaking = connected && voice && !muted;
    const state = muted ? 'Microfone desligado' : speaking ? 'Falando' : '';
    const label = [name, size === 'host' && 'Anfitrião', state].filter(Boolean).join(' · ');
    return <div className={`native-call-person ${size} ${speaking ? 'is-speaking' : ''}`}
      data-speaking={speaking} data-muted={muted} title={label}>
      <div className="native-call-portrait">
        {speaking && <span className="native-speaking-ring" aria-hidden="true" />}
        <NativeAvatar name={name} profile={profile} />
        {size === 'host' && <span className="native-host-label">Anfitrião</span>}
        {muted && <ApkIcon name="ic_voice_muted" className="aa-mute-badge"/>}
        {profile?.uid && onProfile && <button className="aa-open-speaker" aria-label={'Ver perfil de ' + label}
          type="button" onClick={() => onProfile(profile)}/>}
      </div>
      {size === 'presenter' && <span className="native-call-name" dir="auto">{name}</span>}
      {state && <span className="sr-only">{state}</span>}
    </div>;
  }
  return <section className="native-call-header" aria-label="Participantes da chamada" data-native-call-header>
    <div className="native-live-users">
      {roster.hostProfile && portrait(roster.hostProfile, 'host', roster.hostSpeaking, roster.hostMuted)}
      <div className="native-call-count" aria-label={`${roster.count} pessoas na sala`}><i /><span>{roster.count}</span></div>
      <div className="native-call-audience" role="list" aria-label="Participantes">
        {roster.attendees.map(user => <div role="listitem" key={user.userProfile?.uid || user.channelUid}>
          {portrait(user.userProfile, 'audience', roster.isSpeaking(user), roster.isMuted(user))}
        </div>)}
      </div>
      <button type="button" className="native-call-more" aria-label="Controles da chamada" title="Controles da chamada" onClick={onControls}><ApkIcon name="ic_chat_input_menu_button"/></button>
    </div>
    {!!roster.presenters.length && <div className="native-voice-presenters" role="list" aria-label="Apresentadores">
      {roster.presenters.map(user => <div role="listitem" key={user.userProfile?.uid || user.channelUid}>
        {portrait(user.userProfile, 'presenter', roster.isSpeaking(user), roster.isMuted(user))}
      </div>)}
    </div>}
    {onInvite && <div className="aa-call-invite"><button type="button" onClick={onInvite} disabled={!connected}>
      <ApkIcon name="ic_rtc_invite"/>Convidar membro</button></div>}
    {(!connected || error) && <div className="native-call-status" role={error ? 'status' : undefined}>
      <span>{error || 'Conectando ao áudio da sala…'}</span>
      {error && <><button type="button" onClick={onAudio}>Liberar som</button><button type="button" onClick={onReconnect}>Reconectar</button></>}
    </div>}
  </section>;
}
