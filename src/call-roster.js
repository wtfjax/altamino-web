/** SRLiveUserLayout: role 1 = presenter, role 2 = audience; host is explicit isHost,
 * disambiguated by the real organizer because public WS flags every presenter. Never choose the first speaker as host. */
export function nativeCallRoster(users, organizer, speakingIds = [], mutedIds = []) {
  const active = new Map();
  for (const user of Array.isArray(users) ? users : []) {
    if (!user || user.isOffline || ![1, 2].includes(Number(user.joinRole))) continue;
    if (!user.userProfile?.uid && user.channelUid == null) continue;
    const key = user.userProfile?.uid || String(user.channelUid);
    active.set(key, user);
  }
  const list = [...active.values()];
  const hosts = list.filter(u => Number(u.joinRole) === 1 && u.isHost === true);
  // Public WS sets isHost for EVERY presenter. Disambiguate with the real
  // chat organizer, never arbitrarily promote the first flagged speaker.
  const host = organizer?.uid ? list.find(u => u.userProfile?.uid === organizer.uid)
    : hosts.length === 1 ? hosts[0] : undefined;
  const hostProfile = organizer || host?.userProfile;
  const hostUid = hostProfile?.uid;
  const speaking = new Set(speakingIds.map(String));
  const muted = new Set(mutedIds.map(String));
  const matches = (set, user) => Boolean(user && (
    (user.channelUid != null && user.channelUid !== 0 && set.has(String(user.channelUid))) ||
    (user.userProfile?.uid && set.has(user.userProfile.uid))
  ));
  const isMuted = user => Number(user?.joinRole) === 1 && matches(muted, user);
  const isSpeaking = user => Number(user?.joinRole) === 1 && !isMuted(user) && matches(speaking, user);
  return {
    host, hostProfile,
    hostSpeaking: host ? isSpeaking(host) : Boolean(hostUid && speaking.has(hostUid) && !muted.has(hostUid)),
    hostMuted: host ? isMuted(host) : Boolean(hostUid && muted.has(hostUid)),
    attendees: list.filter(u => u !== host),
    audience: list.filter(u => Number(u.joinRole) === 2 && u.userProfile?.uid !== hostUid),
    presenters: list.filter(u => Number(u.joinRole) === 1 && u !== host),
    count: list.length,
    isSpeaking,
    isMuted,
  };
}
/** No timer, fake energy or inferred speech from membership/role. */
export function activeSpeakerIdentities(participants) {
  return [...new Set([...participants].filter(p => p.isSpeaking && [...p.trackPublications.values()].some(track =>
    track.kind === 'audio' && track.source !== 'screen_share_audio' && !track.isMuted)).map(p => p.identity))].sort();
}

// Unpublished microphone and an explicit mute both mean the presenter has no open mic.
// An unknown state (no RTC identity yet) must not label a quiet speaker as muted.
export function mutedMicrophones(participants) {
  return [...new Set([...participants].filter(p => p.identity && p.isMicrophoneEnabled === false)
    .map(p => p.identity))].sort();
}
