// Keep Android profile extras and account metadata out of chat responses.
// Events and HTTP history use one shape, including quoted messages.
function fields(object, names) {
  const value = {};
  for (const key of names) if (object?.[key] !== undefined) value[key] = object[key];
  return value;
}
function rows(list, encode) {
  return Array.isArray(list) ? list.filter(Boolean).map(entry => encode(entry)) : undefined;
}
function visual(item) {
  if (!item) return;
  return fields(item, ['resourceUrl', 'icon', 'frameId', 'version', 'name', 'config', 'backgroundImage', 'bubbleId']);
}
export function safeProfile(p) {
  if (!p) return;
  const ext = p.extensions;
  return {
    ...fields(p, ['uid', 'icon', 'role', 'accountMembershipStatus', 'isNicknameVerified']),
    ...(!ext?.__disabledLevel__ ? fields(p, ['level', 'reputation']) : {}),
    nickname: typeof p.nickname === 'string' ? p.nickname : 'Membro',
    avatarFrame: visual(p.avatarFrame),
    extensions: ext && {
      isMemberOfTeamAmino: ext.isMemberOfTeamAmino,
      altaminoNameStyle: ext.altaminoNameStyle && fields(ext.altaminoNameStyle, ['colors']),
      profileBadge: ext.profileBadge && fields(ext.profileBadge, ['kind', 'icon', 'imageUrl', 'emoji', 'value', 'label']),
      customTitles: rows(ext.customTitles, item => fields(item, ['title', 'color'])),
    },
  };
}
export function safeMessage(m, withReply = true) {
  if (!m) return;
  const ext = m.extensions;
  return {
    ...fields(m, ['messageId', 'threadId', 'ndcId', 'uid', 'content', 'createdTime', 'mediaType', 'mediaValue', 'mediaList', 'type', 'chatBubbleId']),
    author: safeProfile(m.author),
    extensions: ext && {
      ...(m.type === 120 && Number.isSafeInteger(ext.tippingCoins) && ext.tippingCoins > 0 ? { tippingCoins: ext.tippingCoins } : {}),
      duration: ext.duration, altaminoSpoiler: ext.altaminoSpoiler === true || undefined,
      sticker: ext.sticker && fields(ext.sticker, ['stickerId', 'name', 'icon', 'iconV2', 'smallIcon', 'smallIconV2', 'mediumIcon', 'mediumIconV2', 'status']),
      replyMessage: withReply ? safeMessage(ext.replyMessage, false) : undefined,
    },
  };
}
export function safeThread(chat) {
  if (!chat) return;
  const ext = chat.extensions;
  return {
    ...fields(chat, ['ndcId', 'threadId', 'uid', 'title', 'type', 'icon', 'latestActivityTime', 'membersCount', 'backgroundImage',
      'membershipStatus', 'status', 'unreadCount', 'isPinned', 'lastReadTime', 'content']),
    author: safeProfile(chat.author),
    membersSummary: rows(chat.membersSummary, safeProfile),
    lastMessageSummary: safeMessage(chat.lastMessageSummary),
    chatBubbles: chat.chatBubbles && Object.fromEntries(Object.entries(chat.chatBubbles).map(([uid, item]) => [uid, visual(item)])),
    extensions: ext && {
      ...fields(ext, ['coHost', 'channelType', 'vvChatJoinType', 'bm', 'announcement', 'pinAnnouncement']),
      ...(typeof ext.style?.backgroundMediaList?.[0]?.[1] === 'string' ? {
        style: { backgroundMediaList: [[100, ext.style.backgroundMediaList[0][1]]] },
      } : {}),
      lastMembersSummary: rows(ext.lastMembersSummary, safeProfile),
    },
  };
}
function participant(m) {
  if (!m) return;
  return { ...fields(m, ['channelUid', 'joinRole', 'isHost', 'isOffline']), userProfile: safeProfile(m.userProfile) };
}
export function safePresence(value) {
  return { thread: safeThread(value.thread), channelType: value.channelType, participants: rows(value.participants, participant) || [] };
}
export function safePacket({ t, o }) {
  return {
    t,
    o: o && {
      ...fields(o, ['ndcId', 'threadId', 'channelType', 'joinRole', 'reason', 'playlist']),
      userList: rows(o.userList, participant), user: participant(o.user),
      chatMessage: safeMessage(o.chatMessage), message: safeMessage(o.message),
    },
  };
}

export const ownProfile = p => ({ ...safeProfile(p), content: typeof p.content === 'string' ? p.content.slice(0, 10000) : undefined });
