import { encodeVoice } from './direct-voice';
import { artwork, direct, extension, calls } from './runtime';
import { Fragment, type ReactNode, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronDown, ChevronRight, Compass, Globe2, Info, Leaf, LoaderCircle, LogOut, Menu, MessageCircle, Moon, Plus, Link2, Reply, Search, Settings2, ShieldCheck, Sun, Users, X } from 'lucide-react';
import { api, ApiError, safeUrl } from './api';
import { NewChat } from './forum/NewChat';
import { useForum } from './forum/shared';
import { WebCallBar } from './forum/CallInvite';
import { readCallLink } from './call-link.js';
import { RoomDetails, TipDialog, InviteMembers } from './RoomTools';
import { VoiceNote } from './VoiceNote';
import { Coins } from './BrandIcons';
import { ProfileSheet, chatPerson } from './forum/Profile';
import AudioPlayer from './AudioPlayer';
import StickerPicker from './StickerPicker';
import NativeCallHeader from './NativeCallHeader';
import { matchesCallRoom, updateCallPresence } from './call-events.js';
import { ApkIcon, NativeAvatar as Avatar, Nickname, NativeBubble, NativeText } from './NativePresentation';
import { androidColor, chatWallpaper, stickerPresentation } from './presentation.js';
import { audioMessageMedia } from './audio-media.js';
import { channelTypeFromMessage, describeSystemMessage, joinableStart, roomDescription } from './chat-events.js';
import type { CallControls } from './CallPanel';
import type { CallMode, CallSession, ChannelUser, Chat, Community, Message, Packet, Profile, Sticker } from './types';

function encodeFile(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });
}

const CallPanel = !calls ? null : lazy(() => import('./CallPanel'));
const time = (value?: string) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
function unread(chat: Chat, viewer: string) {
  if (chat.unreadCount !== undefined) return chat.unreadCount > 0;
  const last = chat.lastMessageSummary;
  if (last?.uid === viewer || last?.author?.uid === viewer) return false;
  return !!chat.lastReadTime && Date.parse(last?.createdTime || chat.latestActivityTime || '') > Date.parse(chat.lastReadTime);
}
const previewOf = (chat: Chat) => chat.lastMessageSummary?.extensions?.altaminoSpoiler ? 'Mensagem com spoiler' : chat.lastMessageSummary?.content || describeSystemMessage(chat.lastMessageSummary || {})?.text || (Number(chat.lastMessageSummary?.mediaType) === 110 ? 'Mensagem de voz' : 'Abra a conversa para ver as mensagens.');

function Spoiler({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  const [reveal, show] = useState(false);
  if (hidden && !reveal) return <button type="button" className="aa-spoiler" onClick={() => show(true)}>Mostrar spoiler</button>;
  return <>{children}</>;
}
function Brand({ compact = false }: { compact?: boolean }) {
  return <div className={'brand' + (compact ? ' compact' : '')}><img className="native-brand-icon" src={artwork('/altamino-oficial-pt.png')} alt="AltAmino" /></div>;
}

type ChatProps = {
  profile: Profile;
  communities: Community[];
  light: boolean;
  onTheme: () => void;
  onLogout: () => void;
  onCallChange: (active: boolean) => void;
  target?: import('./forum/model').ChatTarget;
  visible: boolean;
};

export default function ChatWorkspace({ profile, communities, light, onTheme, onLogout, onCallChange, target, visible }: ChatProps) {
  const { visualRevision } = useForum();
  // The list can combine communities. Each open thread still has its own scope.
  const [listScope, setListScope] = useState<number | null>(target?.ndcId ?? null);
  const [ndcId, setNdcId] = useState(target?.ndcId ?? 0);
  const [chatRefresh, reloadChats] = useState(0);
  const [newDialog, showNew] = useState(false);
  const contacts = useRef(new Map<string, { name: string; icon?: string }>());
  function counterpart(chat: Chat) {
    return chat.membersSummary?.find(m => m.uid !== profile.uid);
  }
  function titleOf(chat: Chat) {
    return chat.title || contacts.current.get(chat.threadId)?.name ||
      chat.membersSummary?.filter(m => m.uid !== profile.uid).map(m => m.nickname).join(', ') ||
      (chat.type === 0 ? 'Conversa privada' : 'Conversa');
  }
  function iconOf(chat: Chat) {
    return chat.icon || contacts.current.get(chat.threadId)?.icon || counterpart(chat)?.icon;
  }
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [linkedRoom, setLinkedRoom] = useState(() => extension ? readCallLink(location.hash) : null);
  const [speakerHint, setSpeakerHint] = useState('');
  // The first live status must be fresh. A cached sidebar row or an old
  // "call started" message isn't enough to interrupt someone with a popup.
  const visit = useMemo(() => !calls && visible && activeChat ? { ndcId, threadId: activeChat.threadId } : null,
    [visible, ndcId, activeChat?.threadId]);
  const [checkedVisit, setCheckedVisit] = useState<{ visit: typeof visit; live: boolean }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [reply, setReply] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [connected, setConnected] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const [chatError, setChatError] = useState('');
  const [detail, setDetail] = useState(false);
  const [wide, setWide] = useState(() => matchMedia('(min-width:1100px)').matches);
  const [wideDetails, setWideDetails] = useState(true);
  const [tool, showTool] = useState<'voice' | 'invite' | 'coins'>();
  const [person, viewPerson] = useState<Profile>();
  const detailsOpen = wide ? wideDetails : detail;
  const closeDetails = () => wide ? setWideDetails(false) : setDetail(false);
  const invite = () => showTool('invite');
  const dismissTool = () => showTool(undefined);
  useEffect(() => {
    const viewport = matchMedia('(min-width:1100px)');
    const update = () => { setWide(viewport.matches); setDetail(false); };
    viewport.addEventListener('change', update);
    return () => viewport.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    setDetail(false); dismissTool(); viewPerson(undefined);
  }, [activeChat?.threadId, ndcId, visible]);
  useEffect(() => { setRoomUsers([]); }, [activeChat?.threadId, ndcId]);
  const [communityPicker, setCommunityPicker] = useState(false);
  const [chatLink, setChatLink] = useState(() => new URLSearchParams(location.search).get('chatLink') || '');
  const [linkDialog, setLinkDialog] = useState(() => Boolean(new URLSearchParams(location.search).get('chatLink')));
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [settings, setSettings] = useState(false);
  const [mobileChats, setMobileChats] = useState(true);
  const [callMode, setCallMode] = useState<CallMode | null>(null);
  const [startRoom, setStartRoom] = useState(false);
  const [audience, setAudience] = useState(false);
  const [joining, setJoining] = useState(false);
  const [call, setCall] = useState<CallSession | null>(null);
  const [roomUsers, setRoomUsers] = useState<ChannelUser[]>([]);
  const [remoteMuted, setRemoteMuted] = useState<string[]>([]);
  const [speakingIds, setSpeakingIds] = useState<string[]>([]);
  const [roomRefresh, setRoomRefresh] = useState(0);
  const [stickerPicker, setStickerPicker] = useState(false);
  const [inputMenu, setInputMenu] = useState(false);
  const [listening, setListening] = useState(false);
  const [listenError, setListenError] = useState('');
  // Entrar como ouvinte exige uma ação explícita para a sala selecionada.
  const [listenFor, listen] = useState<string | null>(null);
  const [callMinimized, setCallMinimized] = useState(true);
  const [mediaReady, setMediaReady] = useState(false);
  const [remoteAudioAvailable, setRemoteAudioAvailable] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [presenterConfirm, setPresenterConfirm] = useState(false);
  const [presenterBusy, setPresenterBusy] = useState(false);
  const [waitingToSpeak, setWaitingToSpeak] = useState(false);
  const [packet, setPacket] = useState<Packet>();
  const shown = useRef(visible);
  shown.current = visible;
  const bottom = useRef<HTMLDivElement>(null);
  const messageList = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const callControls = useRef<CallControls>(null);
  const callRef = useRef(call);
  const autoQueue = useRef<Promise<void>>(Promise.resolve());
  const listRef = useRef(listScope);
  listRef.current = listScope;
  const drafts = useRef(new Map<string, { draft: string; reply: Message | null; attachment: string | null }>());
  const activeDraft = useRef('');
  useLayoutEffect(() => {
    const key = activeChat ? ndcId + '/' + activeChat.threadId : '';
    if (activeDraft.current !== key) {
      activeDraft.current = key;
      const entry = drafts.current.get(key);
      setDraft(entry?.draft || ''); setReply(entry?.reply || null); setAttachment(entry?.attachment || null);
    } else if (key && (draft || reply || attachment)) drafts.current.set(key, { draft, reply, attachment });
    else drafts.current.delete(key);
  }, [activeChat?.threadId, ndcId, draft, reply, attachment]);
  const waitingRef = useRef<string | null>(null);
  const approvalBusy = useRef(false);
  const activeRef = useRef(activeChat);
  const ndcRef = useRef(ndcId);
  const scrollToBottom = useRef(true);
  activeRef.current = activeChat; ndcRef.current = ndcId; callRef.current = call;
  const showNotice = useCallback((text: string) => setNotice(text), []);
  const endCall = useCallback(() => {
    listen(null);
    callRef.current = null; waitingRef.current = null;
    setCall(null); setWaitingToSpeak(false); setMediaReady(false); setMicrophoneEnabled(false);
    setPresenterConfirm(false); setListenError(''); setRoomRefresh(n => n + 1);
    showTool(current => current === 'invite' ? undefined : current);
  }, []);

  useEffect(() => { onCallChange(Boolean(call)); }, [call, onCallChange]);
  useEffect(() => {
    if (!extension || !linkedRoom) return;
    history.replaceState(null, '', '#chats');
    if (!visible || activeChat || target || listScope !== null) { setLinkedRoom(null); return; }
    const { ndcId: scopeId, threadId, intent } = linkedRoom;
    const controller = new AbortController();
    api<{ chat: Chat }>('/rtc/linked-chat/' + encodeURIComponent(threadId) + '?ndcId=' + scopeId, { signal: controller.signal })
      .then(({ chat }) => {
        if (controller.signal.aborted || activeRef.current) return;
        if (chat.threadId !== threadId || (chat.ndcId != null && chat.ndcId !== scopeId)) throw new Error();
        selectChat(chat, scopeId);
        if (!roomDescription(chat.extensions?.channelType)) showNotice('A chamada já terminou. O chat continua disponível.');
        else if (intent === 'speak') setSpeakerHint(scopeId + ':' + threadId);
      })
      .catch(() => { if (!controller.signal.aborted) showNotice('Não foi possível abrir essa sala. Confira a conta e selecione a conversa na lista.'); })
      .finally(() => { if (!controller.signal.aborted) setLinkedRoom(null); });
    return () => controller.abort();
  }, [linkedRoom, visible, activeChat, target, listScope, showNotice]);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(''), 7000); return () => clearTimeout(timer); } }, [notice]);
  useEffect(() => {
    if (!visible || !settings && !communityPicker && !callMode && !presenterConfirm && !linkDialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const selector = 'button:not(:disabled),input:not(:disabled),a[href],textarea:not(:disabled)';
    dialog?.querySelector<HTMLElement>(selector)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !joining && !presenterBusy && !linkBusy) { setSettings(false); setCommunityPicker(false); setCallMode(null); setPresenterConfirm(false); setLinkDialog(false); }
      if (event.key === 'Tab' && dialog) {
        const controls = [...dialog.querySelectorAll<HTMLElement>(selector)];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [visible, settings, communityPicker, callMode, joining, presenterConfirm, presenterBusy, linkDialog, linkBusy]);
  useEffect(() => {
    if (!target) return;
    if (callRef.current && !callRef.current.audience) {
      showNotice('Encerre a apresentação antes de mudar de conversa.'); return;
    }
    if (sending || uploading) {
      showNotice('Aguarde o envio antes de trocar de chat.'); return;
    }
    selectCommunity(target.ndcId);
    setDetail(false); setFilter('all'); setSearch('');
    if (target.chat) {
      const row = target.chat;
      selectChat(row, target.ndcId);
      setChats(old => [row, ...old.filter(c => c.threadId !== row.threadId)]);
    } else setMobileChats(true);
  }, [target]);

  useEffect(() => {
    if (!profile || !visible) return;
    const controller = new AbortController();
    let busy = false;
    async function load(initial = false) {
      if (busy || controller.signal.aborted || document.hidden || !shown.current) return;
      busy = true;
      if (initial) { setLoadingChats(true); setChatError(''); }
      try {
        const data = await api<{ chats: Chat[] }>(listScope === null ? '/chats?all=1' : '/chats?ndcId=' + listScope, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setChats(data.chats); setChatError('');
          setActiveChat(current => current ? data.chats.find(chat => chat.threadId === current.threadId) || current : current);
        }
      } catch (err) {
        if (!controller.signal.aborted) setChatError(err instanceof Error ? err.message : 'Não foi possível carregar as conversas.');
      } finally { busy = false; if (!controller.signal.aborted) setLoadingChats(false); }
    }
    void load(true);
    const timer = setInterval(() => void load(), 25000);
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [profile, listScope, visible, chatRefresh]);

  useEffect(() => {
    if (!profile || !calls) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    async function subscribe() {
    const events = import.meta.env.MODE === 'desktop' ? new EventSource('/api/events') : (await import('./direct')).extensionEvents();
    if (disposed) { events.close(); return; }
    unsubscribe = () => events.close();
    events.addEventListener('status', event => {
      const data = JSON.parse((event as MessageEvent).data);
      setConnected(Boolean(data.connected));
      if (data.callInterrupted) {
        callRef.current = null; waitingRef.current = null;
        setCall(null); setWaitingToSpeak(false); setPresenterConfirm(false); setMediaReady(false); setMicrophoneEnabled(false);
        showNotice('A conexão com a sala caiu. Vou tentar reconectar como ouvinte quando o serviço voltar.');
      }
      if (data.error) showNotice(data.error + ' As conversas continuam disponíveis por atualização periódica.');
    });
    events.addEventListener('packet', event => {
      const incoming: Packet = JSON.parse((event as MessageEvent).data);
      setPacket(incoming);
      const incomingThread = incoming.o?.threadId;
      if (incoming.t === 130 && incomingThread && waitingRef.current === `${incoming.o?.ndcId || 0}:${incomingThread}`) void acceptApproval();
      if (incoming.t === 128 && matchesCallRoom(incoming, callRef.current) && incoming.o?.joinRole !== 1) {
        const current = callRef.current;
        if (current) {
          const demoted = { ...current, audience: true };
          callRef.current = demoted; setCall(demoted); setMicrophoneEnabled(false); waitingRef.current = null; setWaitingToSpeak(false);
          api<Partial<CallSession>>('/rtc/token', { method: 'POST', body: {} }).then(credentials => {
            if (callRef.current === demoted) { const next = { ...demoted, ...credentials }; callRef.current = next; setCall(next); }
          }).catch(() => {});
          showNotice('Sua participação como apresentador terminou. Você continua como ouvinte, com o microfone desligado.');
        }
      }
      if (incoming.t === 111 && incomingThread && (incoming.o?.ndcId == null || incoming.o.ndcId === ndcRef.current) && typeof incoming.o?.channelType === 'number') {
        const channelType = incoming.o.channelType;
        setChats(old => old.map(chat => chat.threadId === incomingThread ? { ...chat, extensions: { ...chat.extensions, channelType } } : chat));
        setActiveChat(current => current?.threadId === incomingThread ? { ...current, extensions: { ...current.extensions, channelType } } : current);
      }
      if (activeRef.current && matchesCallRoom(incoming, { threadId: activeRef.current.threadId, ndcId: ndcRef.current })) {
        setRoomUsers(old => updateCallPresence(old, incoming));
      }
      const message = incoming.o?.chatMessage || incoming.o?.message;
      if (incoming.t === 1000 && message?.messageId) {
        const threadId = incoming.o?.threadId || (message as Message & { threadId?: string }).threadId;
        const eventNdc = incoming.o?.ndcId;
        if (listRef.current !== null && eventNdc !== undefined && eventNdc !== listRef.current) return;
        const active = threadId === activeRef.current?.threadId && (eventNdc === undefined || eventNdc === ndcRef.current);
        if (active) setMessages(old => old.some(m => m.messageId === message.messageId) ? old : [...old, message]);
        const channelType = channelTypeFromMessage(message);
        if (active && channelType !== null) setActiveChat(current => current && current.threadId === threadId ? { ...current, extensions: { ...current.extensions, channelType } } : current);
        setChats(old => old.map(c => c.threadId === threadId && c.lastMessageSummary?.messageId !== message.messageId ? {
          ...c, lastMessageSummary: { messageId: message.messageId, createdTime: message.createdTime,
            extensions: { altaminoSpoiler: message.extensions?.altaminoSpoiler }, content: message.content || undefined,
            type: message.type, mediaType: message.mediaType, author: message.author },
          ...(channelType !== null ? { extensions: { ...c.extensions, channelType } } : {}), latestActivityTime: message.createdTime,
          unreadCount: message.author?.uid === profile.uid || active && shown.current && !document.hidden && scrollToBottom.current &&
            !!messageList.current?.offsetHeight ? 0 : (c.unreadCount || 0) + 1,
        } : c));
      }
    });
    let lastSessionCheck = 0;
    events.onerror = () => {
      setConnected(false);
      if (Date.now() - lastSessionCheck < 15000) return;
      lastSessionCheck = Date.now();
      api('/session').catch(error => {
        if (error instanceof ApiError && error.status === 401) {
          events.close(); setCall(null); setChats([]); setMessages([]); setActiveChat(null);
          showNotice('Sua sessão expirou. Entre novamente.');
        }
      });
    };
    if (extension) void api('/rtc/connect', { method: 'POST', body: {} }).catch(() => {
      if (!disposed) showNotice('O chat continua por atualização periódica. Confira as permissões da extensão para usar chamadas.');
    });
    }
    void subscribe().catch(() => { if (!disposed) setConnected(false); });
    return () => { disposed = true; unsubscribe?.(); setConnected(false); };
  }, [profile, showNotice]);

  useEffect(() => {
    if (!activeChat || !profile) return;
    const controller = new AbortController();
    const threadId = activeChat.threadId, scopeId = ndcId;
    let running = false;
    async function refreshPresence() {
      if (running || document.hidden || (!shown.current && !callRef.current)) return;
      running = true;
      try {
        const state = await api<{ thread: Chat; channelType: number; participants: ChannelUser[] }>(`/chats/${encodeURIComponent(threadId)}/presence`, { method: 'POST', body: { ndcId: scopeId }, signal: controller.signal });
        if (controller.signal.aborted || activeRef.current?.threadId !== threadId || ndcRef.current !== scopeId) return;
        if (visit) setCheckedVisit(previous => previous?.visit === visit ? previous :
          { visit, live: Boolean(roomDescription(state.channelType)) });
        setRoomUsers(state.participants);
        setActiveChat(current => current?.threadId === threadId ? { ...current, ...state.thread, extensions: { ...current.extensions, ...state.thread.extensions, channelType: state.channelType } } : current);
        setChats(old => old.map(chat => chat.threadId === threadId ? { ...chat, extensions: { ...chat.extensions, channelType: state.channelType } } : chat));
      } catch (error) { if (!controller.signal.aborted) showNotice(error instanceof Error ? `Não foi possível atualizar a sala: ${error.message}` : 'Não foi possível atualizar a sala.'); }
      finally { running = false; }
    }
    void refreshPresence();
    const interval = setInterval(() => void refreshPresence(), 20000);
    return () => { controller.abort(); clearInterval(interval); };
  }, [activeChat?.threadId, ndcId, profile, connected, roomRefresh, visualRevision, showNotice, visit]);

  useEffect(() => {
    let cancelled = false;
    const selection = activeChat;
    const mode = roomDescription(selection?.extensions?.channelType)?.mode;
    const key = selection ? `${ndcId}:${selection.threadId}` : null;
    const task = autoQueue.current.catch(() => {}).then(async () => {
      if (cancelled || !profile) return;
      const previous = callRef.current;
      const same = previous?.threadId === selection?.threadId && previous?.ndcId === ndcId;
      // Não encerrar silenciosamente uma apresentação quando a pessoa só navega entre chats.
      if (previous && !previous.audience && !same) return;
      if (previous && (!same || !mode)) {
        callRef.current = null; setCall(null); setMicrophoneEnabled(false); setMediaReady(false);
        waitingRef.current = null; setWaitingToSpeak(false);
        await api('/rtc/leave', { method: 'POST', body: {} }).catch(() => {});
      }
      if (cancelled || !selection || !mode || !connected || listenFor !== key || !shown.current || document.hidden) return;
      if (callRef.current?.threadId === selection.threadId && callRef.current.ndcId === ndcId) return;
      setListening(true); setListenError('');
      const data = await api<CallSession>('/rtc/join', { method: 'POST', body: { ndcId, threadId: selection.threadId, mode, start: false, audience: true } });
      if (cancelled) { await api('/rtc/leave', { method: 'POST', body: {} }).catch(() => {}); return; }
      const next = { ...data, ndcId, threadId: selection.threadId, title: titleOf(selection) };
      if (data.participants?.length) setRoomUsers(data.participants);
      setPacket(undefined);
      callRef.current = next; setCall(next); setCallMinimized(true); setWaitingToSpeak(false);
    }).catch(error => {
      if (!cancelled) { const text = error instanceof Error ? error.message : 'Não foi possível ouvir a sala.'; setListenError(text); showNotice(text); }
    }).finally(() => { if (!cancelled) setListening(false); });
    autoQueue.current = task;
    return () => { cancelled = true; };
  }, [activeChat?.threadId, activeChat?.extensions?.channelType, ndcId, profile, connected, listenFor, roomRefresh, showNotice]);

  useEffect(() => {
    const visible = () => { if (!document.hidden) setRoomRefresh(value => value + 1); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, []);

  useEffect(() => {
    if (!activeChat || !profile) return;
    setHasMore(false); setNextPageToken(null);
    scrollToBottom.current = true;
    const controller = new AbortController();
    setMessages([]); setLoadingMessages(true); setDelayed(false);
    let failures = 0, retryAt = 0, initialized = false;
    const path = `/chats/${encodeURIComponent(activeChat.threadId)}/messages?ndcId=${ndcId}`;
    let busy = false;
    async function load(initial = false) {
      if (busy || controller.signal.aborted || document.hidden || !shown.current) return;
      busy = true;
      try {
        if (Date.now() < retryAt && !initial) return;
        const data = await api<{ messages: Message[]; hasMore: boolean; nextPageToken: string | null }>(path, { signal: controller.signal });
        if (!controller.signal.aborted) {
          failures = 0; retryAt = 0; setDelayed(false);
          if (!initialized) { initialized = true; setMessages(data.messages.slice().reverse()); setHasMore(data.hasMore); setNextPageToken(data.nextPageToken); }
          else setMessages(old => {
            const merged = new Map(old.map(message => [message.messageId, message]));
            data.messages.forEach(message => merged.set(message.messageId, message));
            return [...merged.values()].sort((a, b) => Date.parse(a.createdTime) - Date.parse(b.createdTime));
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (direct) {
          setDelayed(true);
          retryAt = Date.now() + Math.min(60000, 5000 * 2 ** Math.min(4, failures++));
        }
        if (initial) showNotice(err instanceof Error ? err.message : 'Não foi possível carregar o histórico.');
      }
      finally { busy = false; if (!controller.signal.aborted) setLoadingMessages(false); }
    }
    void load(true);
    const timer = setInterval(() => void load(), direct ? 5000 : 15000);
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', refresh);
    refreshHistory.current = refresh;
    return () => {
      controller.abort(); clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      refreshHistory.current = null;
    };
  }, [activeChat?.threadId, profile, ndcId, showNotice]);

  useEffect(() => { if (visible && scrollToBottom.current && messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight; }, [visible, messages, activeChat, loadingMessages]);

  // Update read state only when the recipient can actually see the last message.
  const last = messages.at(-1);
  const lastRead = useRef(new Map<string, string>());
  const refreshHistory = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible) refreshHistory.current?.();
  }, [visible]);
  useEffect(() => {
    const el = messageList.current;
    if (!el || !visible || !last || !activeChat || !last.createdTime || !last.messageId ||
      loadingMessages || last.author?.uid === profile.uid) return;
    const threadId = activeChat.threadId;
    const key = ndcId + '/' + threadId;
    const cutoff = Math.max(Date.parse(activeChat.lastReadTime || '') || 0, Date.parse(lastRead.current.get(key) || '') || 0);
    if (cutoff >= Date.parse(last.createdTime)) return;
    let timer = 0;
    const maybeRead = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden || !shown.current || !el.offsetHeight || document.querySelector('dialog[open],.modal-scrim') || el.scrollHeight - el.scrollTop - el.clientHeight > 30 ||
            activeRef.current?.threadId !== threadId || ndcRef.current !== ndcId ||
            lastRead.current.get(key) === last.createdTime) return;
        lastRead.current.set(key, last.createdTime);
        setChats(rows => rows.map(c => c.threadId === threadId ? { ...c, lastReadTime: last.createdTime, unreadCount: 0 } : c));
        api('/chats/' + encodeURIComponent(threadId) + '/read', {
          method: 'POST', body: { ndcId, messageId: last.messageId, createdTime: last.createdTime },
        }).catch(() => { if (lastRead.current.get(key) === last.createdTime) lastRead.current.delete(key); });
      }, 700);
    };
    maybeRead();
    el.addEventListener('scroll', maybeRead, { passive: true });
    document.addEventListener('visibilitychange', maybeRead);
    return () => { window.clearTimeout(timer); el.removeEventListener('scroll', maybeRead); document.removeEventListener('visibilitychange', maybeRead); };
  }, [activeChat?.threadId, activeChat?.lastReadTime, ndcId, last?.messageId, last?.createdTime, visible, mobileChats, loadingMessages, profile]);
  function startDirect({ ndcId: spaceId, chat }: { ndcId: number; chat: Chat }) {
    showNew(false);
    contacts.current.set(chat.threadId, { name: titleOf(chat), icon: chat.icon });
    if (listScope !== null && listScope !== spaceId) {
      setListScope(spaceId); setChats([chat]);
    } else setChats(old => [chat, ...old.filter(c => c.threadId !== chat.threadId)]);
    setSearch(''); setFilter('all');
    selectChat(chat, spaceId);
  }

  function selectCommunity(id: number | null) {
    if (id === listScope) { setCommunityPicker(false); return; }
    if (call && !call.audience) { showNotice('Saia da apresentação atual antes de trocar de comunidade.'); return; }
    if (sending || uploading) { showNotice('Aguarde o envio antes de trocar de comunidade.'); return; }
    listen(null); setListScope(id); setNdcId(id ?? 0); setActiveChat(null); setDetail(false);
    setMessages([]); setChats([]); setSearch(''); setFilter('all'); setCommunityPicker(false); setMobileChats(true);
  }
  function selectChat(chat: Chat, scopeId = listScope ?? chat.ndcId ?? 0) {
    if (sending || uploading) { showNotice('Aguarde o envio antes de trocar de chat.'); return; }
    if (call && !call.audience && (call.ndcId !== scopeId || call.threadId !== chat.threadId)) {
      showNotice('Saia da apresentação atual antes de trocar de chat.'); return;
    }
    if (chat.threadId !== activeChat?.threadId || scopeId !== ndcId) {
      setSpeakerHint('');
      listen(null); setListenError(''); setPresenterConfirm(false); setDetail(false); setMessages([]);
    }
    setNdcId(scopeId); setStickerPicker(false); setInputMenu(false);
    if (chat.threadId !== activeRef.current?.threadId || scopeId !== ndcRef.current) setActiveChat(chat);
    setChats(old => old.map(c => c.threadId === chat.threadId ? { ...c, unreadCount: 0 } : c)); setMobileChats(false);
  }

  async function enterChatByLink(event: FormEvent) {
    event.preventDefault();
    if (linkBusy) return;
    if (callRef.current && !callRef.current.audience) { setLinkError('Saia da apresentação atual antes de abrir outro chat.'); return; }
    if (sending || uploading) { setLinkError('Aguarde o envio antes de trocar de chat.'); return; }
    setLinkBusy(true); setLinkError('');
    try {
      const result = await api<{ chat: Chat; ndcId: number; joined: boolean }>('/chats/open-link', { method: 'POST', body: { url: chatLink } });
      setChats(old => [result.chat, ...(ndcRef.current === result.ndcId ? old.filter(c => c.threadId !== result.chat.threadId) : [])]);
      setListScope(result.ndcId); setNdcId(result.ndcId); setSearch(''); setFilter('all'); setDetail(false);
      listen(null); setListenError(''); setStickerPicker(false); setInputMenu(false); setReply(null);
      setActiveChat(result.chat); setMobileChats(false); setLinkDialog(false);
      const currentUrl = new URL(location.href); currentUrl.searchParams.delete('chatLink');
      history.replaceState(null, '', currentUrl.pathname + currentUrl.search + currentUrl.hash);
      showNotice(result.joined ? 'Você entrou no chat.' : 'Chat aberto.');
    } catch (error) { setLinkError(error instanceof Error ? error.message : 'Não foi possível entrar neste chat.'); }
    finally { setLinkBusy(false); }
  }

  async function olderMessages() {
    if (!activeChat || loadingMessages || !nextPageToken) return;
    setLoadingMessages(true);
    const id = activeChat.threadId, scopeId = ndcId;
    const element = messageList.current, oldHeight = element?.scrollHeight || 0;
    scrollToBottom.current = false;
    try {
      const data = await api<{ messages: Message[]; hasMore: boolean; nextPageToken: string | null }>(`/chats/${encodeURIComponent(id)}/messages?ndcId=${scopeId}&cursor=${encodeURIComponent(nextPageToken)}`);
      if (activeRef.current?.threadId !== id || ndcRef.current !== scopeId) return;
      setMessages(old => { const ids = new Set(old.map(m => m.messageId)); return [...data.messages.slice().reverse().filter(m => !ids.has(m.messageId)), ...old]; });
      setHasMore(data.hasMore);
      setNextPageToken(data.nextPageToken);
      requestAnimationFrame(() => { if (element) element.scrollTop += element.scrollHeight - oldHeight; });
    } catch (err) { showNotice(err instanceof Error ? err.message : 'Erro ao carregar mensagens anteriores.'); }
    finally { if (activeRef.current?.threadId === id && ndcRef.current === scopeId) setLoadingMessages(false); }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!activeChat || !profile || sending || uploading || (!draft.trim() && !attachment)) return;
    setSending(true);
    const current = activeChat, text = draft, media = attachment, replyId = reply?.messageId, scopeId = ndcId;
    try {
      const data = await api<{ message: Message }>(`/chats/${encodeURIComponent(current.threadId)}/messages`, { method: 'POST', body: { ndcId: scopeId, content: text, media, replyTo: replyId } });
      const message = data.message;
      if (!message.messageId) throw new Error('O serviço não confirmou a mensagem. Atualize o histórico antes de reenviar.');
      if (activeRef.current?.threadId === current.threadId && ndcRef.current === scopeId) {
        scrollToBottom.current = true;
        setMessages(old => old.some(m => m.messageId === message.messageId) ? old : [...old, message]);
        setDraft(''); setAttachment(null); setReply(null); composer.current?.focus();
      }
      setChats(old => old.map(c => c.threadId === current.threadId ? { ...c, lastMessageSummary: { content: text || 'Imagem', author: profile }, latestActivityTime: message.createdTime } : c));
    } catch (err) { showNotice(err instanceof Error ? err.message : 'Não foi possível enviar. Seu rascunho foi preservado.'); }
    finally { setSending(false); }
  }

  async function sendNote(clip: Blob) {
    const threadId = activeChat?.threadId;
    if (!threadId || sending || uploading || draft.trim() || attachment) throw new Error('Confira o rascunho antes de enviar.');
    setSending(true);
    try {
      const data = await encodeFile(direct ? await encodeVoice(clip) : clip);
      if (activeRef.current?.threadId !== threadId || ndcRef.current !== ndcId) throw new Error('A conversa mudou. O áudio não foi enviado.');
      const { message } = await api<{ message: Message }>('/chats/' + encodeURIComponent(threadId) + '/voice', {
        method: 'POST', body: { ndcId, data, replyTo: reply?.messageId },
      });
      if (!message?.messageId) throw new Error('O serviço não confirmou o envio.');
      if (activeRef.current?.threadId === threadId && ndcRef.current === ndcId) {
        scrollToBottom.current = true;
        setMessages(old => old.some(m => m.messageId === message.messageId) ? old : [...old, message]);
        setReply(null);
      }
      setChats(old => old.map(c => c.threadId === threadId ? {
        ...c, lastMessageSummary: { author: profile, mediaType: 110 }, latestActivityTime: message.createdTime,
      } : c));
    } finally { setSending(false); }
  }

  async function upload(file?: File) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) { showNotice('Escolha uma imagem JPG, PNG, GIF ou WebP de até 8 MB.'); return; }
    const id = activeChat?.threadId, scopeId = ndcId;
    setUploading(true);
    try {
      const base64 = await encodeFile(file);
      const data = await api<{ url: string }>('/media', { method: 'POST', body: { data: base64, contentType: file.type } });
      if (activeRef.current?.threadId === id && ndcRef.current === scopeId) setAttachment(data.url);
    } catch (err) { showNotice(err instanceof Error ? err.message : 'Não foi possível anexar a imagem.'); }
    finally { setUploading(false); if (fileInput.current) fileInput.current.value = ''; }
  }

  function chooseCall(mode: CallMode) {
    if (listening) { showNotice('Conectando à chamada como ouvinte…'); return; }
    if (call) {
      if (call.threadId === activeChat?.threadId && call.ndcId === ndcId) {
        if (call.audience) setPresenterConfirm(true); else setCallMinimized(false);
      } else showNotice('Você já está apresentando em outra sala. Saia dela antes de participar desta.');
      return;
    }
    const existing = roomDescription(activeRef.current?.extensions?.channelType);
    setCallMode(mode); setStartRoom(!existing); setAudience(Boolean(existing) || mode === 'projection');
  }
  async function beginCall() {
    if (!activeChat || !callMode || joining || listening) return;
    if (callRef.current) { setCallMode(null); setPresenterConfirm(true); return; }
    setJoining(true);
    try {
      const data = await api<CallSession>('/rtc/join', { method: 'POST', body: { ndcId, threadId: activeChat.threadId, mode: callMode, start: startRoom, audience: startRoom ? false : audience } });
      const next = { ...data, ndcId, threadId: activeChat.threadId, title: titleOf(activeChat) };
      // A confirmação pode chegar antes do aviso do canal. Não sair de uma sala recém-aberta.
      if (startRoom) {
        const channelType = { voice: 1, video: 4, projection: 5 }[callMode];
        const live = (chat: Chat) => chat.threadId === activeChat.threadId ? { ...chat, extensions: { ...chat.extensions, channelType } } : chat;
        setActiveChat(c => c && live(c)); setChats(old => old.map(live));
      }
      if (data.participants?.length) setRoomUsers(data.participants);
      setPacket(undefined);
      callRef.current = next; setCall(next); setCallMinimized(callMode === 'voice');
      setCallMode(null); setDetail(false); listen(ndcId + ':' + activeChat.threadId);
      setRoomRefresh(n => n + 1);
    } catch (err) { showNotice(err instanceof Error ? err.message : 'Não foi possível entrar na chamada.'); }
    finally { setJoining(false); }
  }

  function reloadInterface() {
    if (draft.trim() || attachment) { showNotice('Envie ou remova seu rascunho antes de atualizar a interface.'); return; }
    location.reload();
  }

  async function reconnectCallMedia() {
    const current = callRef.current;
    if (!current) return;
    const credentials = await api<Partial<CallSession>>('/rtc/token', { method: 'POST', body: {} });
    if (callRef.current !== current) return;
    const next = { ...current, ...credentials };
    callRef.current = next; setCall(next); setMediaReady(false); setMicrophoneEnabled(false); setListenError('');
  }

  async function sendSticker(sticker: Sticker) {
    const chat = activeRef.current, communityId = ndcRef.current;
    if (!chat || sending) return;
    setSending(true);
    try {
      const data = await api<{ message: Message }>(`/chats/${encodeURIComponent(chat.threadId)}/messages`, { method: 'POST', body: { ndcId: communityId, content: '', stickerId: sticker.stickerId, ...(reply ? { replyTo: reply.messageId } : {}) } });
      if (activeRef.current?.threadId === chat.threadId && ndcRef.current === communityId) {
        setMessages(old => old.some(m => m.messageId === data.message.messageId) ? old : [...old, data.message]);
        setReply(null); scrollToBottom.current = true;
      }
    } finally { setSending(false); }
  }

  function openSpeakerConfirmation() {
    if (presenterBusy || listening) return;
    const current = callRef.current;
    if (current && current.threadId === activeRef.current?.threadId && current.ndcId === ndcRef.current) {
      if (waitingRef.current) { void cancelSpeakerRequest(); return; }
      if (current.audience) setPresenterConfirm(true);
      else callControls.current?.toggleMicrophone();
    } else if (roomDescription(activeRef.current?.extensions?.channelType)) {
      if (!connected) { showNotice('Aguarde a conexão ao vivo para entrar na sala.'); return; }
      listen(ndcRef.current + ':' + activeRef.current?.threadId); setRoomRefresh(value => value + 1);
    } else chooseCall('voice');
  }

  function applyPresenterCall(next: CallSession, previous: CallSession) {
    // Uma resposta atrasada não pode promover uma nova sessão da mesma sala.
    if (callRef.current !== previous || !previous.audience) return false;
    const value = { ...previous, ...next, title: previous.title };
    callRef.current = value; setCall(value); setMicrophoneEnabled(false); setMediaReady(false); setWaitingToSpeak(false); waitingRef.current = null;
    return true;
  }

  async function confirmSpeaker() {
    const current = callRef.current;
    if (!current || !current.audience || presenterBusy) return;
    setPresenterBusy(true);
    const key = `${current.ndcId}:${current.threadId}`; waitingRef.current = key;
    try {
      const result = await api<{ status: 'waiting' | 'presenter'; call?: CallSession }>('/rtc/presenter', { method: 'POST', body: { ndcId: current.ndcId, threadId: current.threadId } });
      if (callRef.current !== current || waitingRef.current !== key) return;
      if (result.status === 'presenter' && result.call) {
        if (applyPresenterCall(result.call, current)) showNotice('Você entrou como participante com o microfone desligado.');
      }
      else if (callRef.current?.audience && waitingRef.current === key) { setWaitingToSpeak(true); showNotice('Pedido enviado. Você continua ouvindo enquanto aguarda a liberação do apresentador.'); }
      setPresenterConfirm(false);
    } catch (error) { waitingRef.current = null; showNotice(error instanceof Error ? error.message : 'Não foi possível solicitar participação.'); }
    finally { setPresenterBusy(false); }
  }

  async function acceptApproval() {
    const current = callRef.current;
    if (!current || !current.audience || !waitingRef.current || approvalBusy.current) return;
    const key = `${current.ndcId}:${current.threadId}`;
    if (waitingRef.current !== key) return;
    approvalBusy.current = true; setPresenterBusy(true);
    try {
      const result = await api<{ status: string; call: CallSession }>('/rtc/presenter/accept', { method: 'POST', body: { ndcId: current.ndcId, threadId: current.threadId } });
      if (waitingRef.current === key && applyPresenterCall(result.call, current)) {
        setPresenterConfirm(false);
        showNotice('O apresentador liberou sua participação. Seu microfone continua desligado.');
      }
    } catch (error) { showNotice(error instanceof Error ? error.message : 'Não foi possível concluir a aprovação.'); }
    finally { approvalBusy.current = false; setPresenterBusy(false); }
  }

  async function cancelSpeakerRequest() {
    const current = callRef.current;
    if (!current || presenterBusy) return;
    waitingRef.current = null; setWaitingToSpeak(false); setPresenterBusy(true);
    try { await api('/rtc/presenter/cancel', { method: 'POST', body: { ndcId: current.ndcId, threadId: current.threadId } }); showNotice('Pedido cancelado. Você continua como ouvinte.'); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'Não foi possível cancelar o pedido.'); }
    finally { setPresenterBusy(false); }
  }


  const community = communities.find(c => c.ndcId === ndcId);
  const wallpaper = activeChat && chatWallpaper(activeChat);
  const customWallpaper = wallpaper && !wallpaper.endsWith('/default-chat-room-background/10_00.png') ? wallpaper : undefined;
  const currentTitle = listScope === null ? 'Todas as conversas' : listScope === 0 ? 'Chats globais' :
    communities.find(c => c.ndcId === listScope)?.name || 'Comunidade ' + listScope;
  const filtered = [...chats].sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned) || (Date.parse(b.latestActivityTime || '') || 0) - (Date.parse(a.latestActivityTime || '') || 0)).filter(c => titleOf(c).toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')) && (filter !== 'unread' || unread(c, profile.uid)) && (filter !== 'groups' || c.type === 1 || c.type === 2 || (c.membersCount || 0) > 2));
  const members = activeChat?.membersSummary || activeChat?.extensions?.lastMembersSummary || [];
  const roomActivity = roomDescription(activeChat?.extensions?.channelType);
  const liveRoom = calls ? roomActivity : null;
  const joinEvent = liveRoom && !call ? joinableStart(messages, activeChat?.extensions?.channelType) : -1;
  const joinIcon = liveRoom?.mode === 'video' ? 'ic_rtc_join_video' :
    liveRoom?.mode === 'projection' ? 'online_category_screen_room' : 'ic_rtc_join_audio';
  const liveUsers = roomUsers.filter(user => !user.isOffline && user.joinRole > 0);
  const thisCall = call?.threadId === activeChat?.threadId && call?.ndcId === ndcId ? call : null;
  const room = activeChat ? { chat: activeChat, ndcId, title: titleOf(activeChat) } : undefined;
  const key = ndcId + ':' + activeChat?.threadId;
  const mutedIds = thisCall && !thisCall.audience && !microphoneEnabled ? [...remoteMuted, profile.uid] : remoteMuted;
  const presence = [...liveUsers];
  if (thisCall && mediaReady) {
    const ownIndex = presence.findIndex(u => u.userProfile?.uid === profile.uid ||
      (thisCall.channelUid != null && thisCall.channelUid !== 0 && u.channelUid === thisCall.channelUid));
    const self = presence[ownIndex];
    const mine = { ...self, channelUid: self?.channelUid ?? thisCall.channelUid ?? 0, joinRole: thisCall.audience ? 2 : 1,
      userProfile: self?.userProfile || members.find(m => m.uid === profile.uid) || profile };
    if (ownIndex === -1) presence.push(mine);
    else presence[ownIndex] = mine;
  }
  const needsApproval = thisCall?.presenterPolicy?.requiresApproval ?? ((activeChat?.extensions?.vvChatJoinType || 1) !== 1);

  const micAction = thisCall?.audience
    ? waitingToSpeak ? 'Cancelar pedido para falar' : needsApproval ? 'Pedir para falar' : 'Participar da chamada'
    : microphoneEnabled ? 'Desligar microfone' : 'Ligar microfone';
  const closeChat = () => {
    if (sending || uploading) { showNotice('Aguarde o envio para fechar a conversa.'); return; }
    if (callRef.current && !callRef.current.audience) { showNotice('Desligue a chamada para fechar a conversa.'); return; }
    listen(null); setActiveChat(null); setMobileChats(true);
  };
  return <div className={`workspace ${mobileChats ? 'mobile-list' : 'mobile-thread'} ${detailsOpen && room ? 'details-open' : ''}`} style={{ '--community-color': androidColor(community?.themePack?.themeColor) || '#00ce7d' } as CSSProperties}>
    <aside className="server-rail" aria-label="Comunidades"><button className={`rail-home ${listScope === null ? 'active' : ''}`} title="Todas as conversas" aria-label="Todas as conversas" onClick={() => selectCommunity(null)}><Brand compact /></button><div className="rail-divider" />
      {communities.slice(0, 8).map(c => <button key={c.ndcId} className={`community-icon ${listScope === c.ndcId ? 'active' : ''}`} title={c.name} aria-label={`Comunidade ${c.name}`} onClick={() => selectCommunity(c.ndcId)}><Avatar name={c.name} url={c.icon} /></button>)}
      <button className="rail-more" title="Todas as comunidades" aria-label="Todas as comunidades" onClick={() => setCommunityPicker(true)}><Compass size={22} /></button><div className="rail-spacer" /><button className="rail-settings" title="Preferências" aria-label="Preferências" onClick={() => setSettings(true)}><Settings2 size={21} /></button><button className="profile-rail" title="Minha conta" aria-label="Minha conta" onClick={() => setSettings(true)}><Avatar name={profile.nickname} url={profile.icon} profile={profile} /><span className={!connected ? 'offline-dot' : 'live-dot'} /></button>
    </aside>
    <aside className="chat-sidebar"><button className="universe-picker" onClick={() => setCommunityPicker(true)}><div><span className="eyebrow">SEU ESPAÇO</span><h1>{currentTitle}</h1></div><ChevronDown size={18} /></button>
      <div className="sidebar-section-title"><h2>Conversas <span>{chats.length}</span></h2>
        <div className="aa-chat-buttons">
          <button className="icon-button" aria-label="Abrir chat por link" title="Abrir chat por link" onClick={() => { setLinkError(''); setLinkDialog(true); }}><Link2 size={19}/></button>
          <button className="aa-icon aa-primary" aria-label="Nova conversa" title="Nova conversa" disabled={sending || uploading || !!call && !call.audience} onClick={() => showNew(true)}><Plus size={19}/></button>
        </div>
      </div>
      <label className="search-field"><Search size={17} /><input aria-label="Buscar uma conversa" placeholder="Buscar uma conversa" value={search} onChange={e => setSearch(e.target.value)} /><kbd>⌕</kbd></label>
      <div className="chat-filters">{[['all', 'Todas'], ['unread', 'Não lidas'], ['groups', 'Em grupo']].map(([value, label]) => <button key={value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <div className="chat-list">{loadingChats ? Array.from({ length: 4 }, (_, i) => <div key={i} className="chat-skeleton"><span /><div><i /><i /></div></div>) : chatError ? <div className="list-empty"><Info size={24} /><p>{chatError}</p><button type="button" className="aa-link" onClick={() => reloadChats(v => v + 1)}>Tentar novamente</button><button className="aa-pill" onClick={() => setCommunityPicker(true)}>Escolher comunidade</button></div> : !filtered.length ? <div className="list-empty"><MessageCircle size={28} /><p>{search ? 'Nenhuma conversa encontrada.' : filter === 'unread' ? 'Tudo em dia por aqui.' : 'Nenhuma conversa neste espaço.'}</p><button className="aa-link" onClick={() => setCommunityPicker(true)}>Escolher comunidade</button></div> : filtered.map(chat => <button key={chat.threadId} className={`chat-row ${activeChat?.threadId === chat.threadId ? 'selected' : ''}`} onClick={() => selectChat(chat)}>
        <Avatar name={titleOf(chat)} url={iconOf(chat)} /><div className="chat-row-main"><div><b>{titleOf(chat)}</b><time>{time(chat.latestActivityTime)}</time></div><p>{previewOf(chat)}</p><span className="chat-meta">{listScope === null && !!chat.ndcId && <span className="aa-chat-scope">{communities.find(c => c.ndcId === chat.ndcId)?.name || 'Comunidade'}</span>}{roomDescription(chat.extensions?.channelType) ? <span className="chat-live-label"><span className="live-dot" />Em chamada</span> : (chat.membersCount || 0) > 2 ? <><Users size={11} />{chat.membersCount} pessoas</> : <><MessageCircle size={11} />Conversa</>}</span></div>{unread(chat, profile.uid) && <span className="unread-badge" aria-label="Não lida">{chat.unreadCount ? chat.unreadCount > 99 ? '99+' : chat.unreadCount : '•'}</span>}
      </button>)}</div>
      <div className="sidebar-bottom"><span className={connected || (direct && !delayed && !chatError) ? 'live-dot' : 'offline-dot'} /><span>{extension && connected ? 'Extensão · tempo real' : direct ? delayed || chatError ? 'Tentando atualizar…' : 'Atualização automática' : connected ? 'Conectado em tempo real' : 'Atualização periódica ativa'}</span></div>
    </aside>
    <div className={'aa-room-stage' + (room ? ' has-room' : '')}>
    <main className="chat-main native-chat" data-native-chat
      style={customWallpaper ? { backgroundImage: 'linear-gradient(#00000026,#00000026),url("' + customWallpaper + '")' } : undefined}>
      {activeChat ? <><header className="chat-header">
        <button className="icon-button native-back" aria-label="Voltar às conversas" onClick={closeChat}><ApkIcon name="ic_back"/></button>
        {roomActivity && <span className="native-live-badge">AO VIVO</span>}
        <div className="chat-header-title"><h2>{titleOf(activeChat)} <span className="native-member-count">({activeChat.membersCount || members.length})</span></h2></div>
        <button className="icon-button native-chat-settings" title="Sobre a conversa" aria-label="Sobre a conversa"
          aria-expanded={detailsOpen} onClick={() => wide ? setWideDetails(!wideDetails) : setDetail(!detail)}><ApkIcon name="ic_chat_setting"/></button>
      </header>
        {visit && <WebCallBar key={key} ndcId={ndcId} threadId={activeChat.threadId} title={titleOf(activeChat)}
          activity={roomActivity} initialLive={checkedVisit?.visit === visit ? checkedVisit.live : undefined}/>}
        {activeChat.extensions?.pinAnnouncement && activeChat.extensions.announcement && <div className="native-announcement"><ApkIcon name="ic_chat_announcement" /><span>{activeChat.extensions.announcement}</span></div>}
        {thisCall?.mode === 'voice' ? <NativeCallHeader users={presence} organizer={activeChat.author || members.find(m => m.uid === activeChat.uid)}
          speakingIds={speakingIds} mutedIds={mutedIds} connected={mediaReady} error={listenError}
          onControls={() => setCallMinimized(!callMinimized)} onAudio={() => callControls.current?.startAudio()}
          onReconnect={() => callControls.current?.reconnect()} onProfile={viewPerson} onInvite={invite}/>
          : liveRoom && <div className="active-call-banner" data-active-call>
            <span className="active-call-icon"><ApkIcon name={liveRoom.mode === 'projection' ? 'online_category_screen_room' :
              liveRoom.mode === 'video' ? 'ic_rtc_channel_type_video' : 'ic_rtc_channel_type_voice'}/></span>
            <div className="active-call-description"><strong>{liveRoom.label}</strong>
              <span>{listenError || (thisCall ? !mediaReady ? 'Conectando…' : thisCall.audience ? remoteAudioAvailable ? 'Ouvindo' : 'Aguardando áudio' :
                microphoneEnabled ? 'Microfone ligado' : 'Microfone desligado' : listening ? 'Conectando…' : speakerHint === key ?
                  'Entre como ouvinte. Depois, toque no microfone para pedir a palavra.' : 'Entre como ouvinte, com o microfone desligado.')}</span></div>
            <div className="active-call-avatars">{liveUsers.slice(0, 3).map(user => <Avatar key={user.userProfile?.uid || user.channelUid}
              name={user.userProfile?.nickname || 'Participante'} profile={user.userProfile}/>)}</div>
            {thisCall && <button className="button secondary small" onClick={() => setCallMinimized(!callMinimized)}>{callMinimized ? 'Ver sala' : 'Minimizar'}</button>}
          </div>}
        <div className="conversation-layout"><div className="conversation-column"><div className="message-list" ref={messageList} onScroll={() => { const el = messageList.current; if (el) scrollToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
          {hasMore && <button className="load-older" disabled={loadingMessages} onClick={() => void olderMessages()}>{loadingMessages ? <LoaderCircle size={15} className="spin" /> : <ArrowDown size={14} />} Mensagens anteriores</button>}
          {loadingMessages && !messages.length ? <div className="message-loading"><LoaderCircle className="spin" size={24} />Carregando mensagens…</div> : !messages.length ? <div className="empty-thread"><Leaf size={28} /><p>Uma conversa começa com um oi.</p></div> : messages.map((message, index) => {
            const previousTime = messages[index - 1]?.createdTime;
            const timeBreak = !previousTime || Math.abs(Date.parse(message.createdTime) - Date.parse(previousTime)) > 300000;
            const system = describeSystemMessage(message);
            if (system) return <article key={message.messageId} className={`chat-system-event ${system.kind}`}>
              <span className="system-event-icon">{system.kind === 'tip' ? <Coins size={21}/> :
                system.kind === 'call-start' || system.kind === 'call-end' ? <ApkIcon name="ic_rtc_join_audio"/> :
                system.kind === 'join' || system.kind === 'leave' ? <Users size={13} /> : <Info size={12} />}</span>
              <span>{system.text}</span><time>{time(message.createdTime)}</time>
              {index === joinEvent && <button type="button" disabled={listening || joining}
                onClick={openSpeakerConfirmation} title="Entrar como ouvinte">
                <ApkIcon name={joinIcon}/>Entrar</button>}
            </article>;
            const own = message.author?.uid === profile.uid;
            const previous = messages[index - 1];
            const grouped = previous && !describeSystemMessage(previous) && previous.author?.uid === message.author?.uid && Math.abs(Date.parse(message.createdTime) - Date.parse(previous.createdTime)) < 180000;
            const media = safeUrl(message.mediaValue);
            const voice = audioMessageMedia(message);
            const sticker = stickerPresentation(message);
            const bubble = activeChat.chatBubbles?.[message.author?.uid || ''];
            return <Fragment key={message.messageId}>{timeBreak && <div className="native-time"><time dateTime={message.createdTime}>{new Date(message.createdTime).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div>}<article className={`message ${own ? 'own' : ''} ${grouped ? 'grouped' : ''}`}>
              <div className="message-avatar">{!grouped && <button disabled={!message.author?.uid}
                aria-label={'Ver perfil de ' + (message.author?.nickname || 'participante')} onClick={() => viewPerson(message.author)}>
                <Avatar name={message.author?.nickname || 'Pessoa'} profile={message.author}/></button>}</div>
              <div className="message-body">{!grouped && <button className="message-author" disabled={!message.author?.uid}
                onClick={() => viewPerson(message.author)}><Nickname profile={message.author} showLevel={ndcId > 0}/></button>}
                <NativeBubble resource={bubble} transparent={Boolean(sticker)} own={own}><Spoiler hidden={message.extensions?.altaminoSpoiler}>{message.extensions?.replyMessage && <blockquote>{message.extensions.replyMessage.author?.nickname}: {message.extensions.replyMessage.extensions?.altaminoSpoiler ? 'Spoiler' : message.extensions.replyMessage.content}</blockquote>}
                  {message.content && <NativeText text={message.content} />}{sticker ? sticker.src ? <img className="message-sticker" src={sticker.src} alt={sticker.name || 'Figurinha'} loading="lazy" referrerPolicy="no-referrer" /> : sticker.emoji ? <span className="message-sticker-emoji">{sticker.emoji}</span> : <span className="sticker-unavailable">Figurinha indisponível</span> : voice ? <AudioPlayer src={voice.src} durationHint={voice.duration} fallbackSrc={direct ? undefined : `/api/chats/${encodeURIComponent(activeChat.threadId)}/messages/${encodeURIComponent(message.messageId)}/audio?ndcId=${ndcId}`} /> : media && ([100, undefined].includes(message.mediaType) ? <a href={media} target="_blank" rel="noreferrer"><img className="message-image" src={media} alt="Imagem enviada na conversa" loading="lazy" referrerPolicy="no-referrer" /></a> : <a href={media} target="_blank" rel="noreferrer">Abrir mídia</a>)}
                  {!message.content && !media && !voice && !sticker && <p className="subtle">{message.type === 100 ? 'Mensagem removida' : 'Mensagem de sistema ou conteúdo não suportado nesta versão.'}</p>}{own && <span className="message-delivery" title={'Confirmada pelo serviço'}><Check size={12} /></span>}
                </Spoiler></NativeBubble>
              </div><button className="message-reply icon-button" aria-label={`Responder a ${message.author?.nickname || 'mensagem'}`} title="Responder" onClick={() => { setReply(message); composer.current?.focus(); }}><Reply size={15} /></button>
            </article></Fragment>;
          })}<div ref={bottom} />
        </div>
        {inputMenu && <div className="native-input-options" role="menu" aria-label="Opções do chat"><button type="button" role="menuitem" onClick={() => { fileInput.current?.click(); setInputMenu(false); }}><ApkIcon name="ic_chat_background_user_upload" />Imagem</button>{calls && <><button type="button" role="menuitem" onClick={() => { chooseCall('voice'); setInputMenu(false); }}><ApkIcon name="ic_rtc_channel_type_voice" />Chamada</button><button type="button" role="menuitem" onClick={() => { chooseCall('video'); setInputMenu(false); }}><ApkIcon name="ic_rtc_channel_type_video" />Vídeo</button><button type="button" role="menuitem" onClick={() => { chooseCall('projection'); setInputMenu(false); }}><ApkIcon name="online_category_screen_room" />Projeção</button></>}</div>}
        {inputMenu && (thisCall || liveRoom) && <div className="native-input-options aa-extra-options">
          <button type="button" onClick={() => { setInputMenu(false); showTool('coins'); }}><ApkIcon name="ic_chat_input_tip"/>Amino Coins</button>
          {!thisCall && <button type="button" disabled={!!draft.trim() || !!attachment} onClick={() => { setInputMenu(false); showTool('voice'); }}><ApkIcon name="ic_chat_input_voice"/>Mensagem de voz</button>}
          {thisCall && <button type="button" onClick={() => { setInputMenu(false); setCallMinimized(false); }}><ApkIcon name="ic_chat_input_menu_button"/>Controles</button>}
        </div>}
        {stickerPicker && <StickerPicker key={`${ndcId}:${activeChat.threadId}`} ndcId={ndcId} onClose={() => setStickerPicker(false)} onSend={sendSticker} onEmoji={emoji => { setDraft(old => (old + emoji).slice(0, 10000)); composer.current?.focus(); }} />}
        <form className="composer-area" onSubmit={event => void send(event)}>
          {reply && <div className="reply-preview"><Reply size={16} /><div><b>Respondendo a {reply.author?.nickname || 'Participante'}</b><p>{reply.extensions?.altaminoSpoiler ? 'Spoiler' : reply.content || 'Mídia'}</p></div><button type="button" className="icon-button" aria-label="Cancelar resposta" onClick={() => setReply(null)}><X size={16} /></button></div>}
          {attachment && <div className="attachment-preview"><img src={safeUrl(attachment)} alt="Imagem para enviar" /><span>Imagem anexada</span><button type="button" className="icon-button" aria-label="Remover anexo" onClick={() => setAttachment(null)}><X size={16} /></button></div>}
          <div className="composer"><button type="button" className="icon-button" aria-label="Opções do chat" title="Opções do chat" aria-expanded={inputMenu} disabled={sending || uploading} onClick={() => { setInputMenu(!inputMenu); setStickerPicker(false); }}>{uploading ? <LoaderCircle size={20} className="spin" /> : <ApkIcon name="ic_chat_input_plus_no_circle" />}</button><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden onChange={e => void upload(e.target.files?.[0])} />
            <button type="button" className="icon-button emoji-button" title="Figurinhas e emojis" aria-label="Figurinhas e emojis" aria-expanded={stickerPicker} onClick={() => { setStickerPicker(!stickerPicker); setInputMenu(false); }}><ApkIcon name={stickerPicker ? 'ic_chat_input_keyboard' : 'ic_chat_input_sticker_button'} /></button><textarea ref={composer} rows={1} aria-label="Escrever mensagem" placeholder="Mensagem…" maxLength={10000} value={draft} disabled={sending} onChange={e => setDraft(e.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
            {draft.trim() || attachment ? <button type="submit" className="send-button" disabled={sending || uploading}
              aria-label="Enviar mensagem">{sending ? <LoaderCircle size={19} className="spin"/> : <ApkIcon name="ic_chat_bottom_send"/>}</button> :
              !thisCall && !liveRoom && <button type="button" className="icon-button aa-chat-voice" title="Mensagem de voz"
                aria-label="Mensagem de voz" disabled={sending || uploading} onClick={() => { setInputMenu(false); setStickerPicker(false); showTool('voice'); }}>
                <ApkIcon name="ic_chat_input_voice"/></button>}
            {!thisCall && !liveRoom && !draft.trim() && !attachment && <button type="button" className="aa-chat-tip"
              title="Enviar Amino Coins" aria-label="Enviar Amino Coins" disabled={sending || uploading}
              onClick={() => { setInputMenu(false); setStickerPicker(false); showTool('coins'); }}><ApkIcon name="ic_chat_input_tip"/></button>}
            {thisCall ? <>
              <button type="button" className={'aa-call-mic' + (thisCall.audience ? ' is-audience' : microphoneEnabled ? '' : ' is-muted')}
                title={micAction} aria-label={micAction} disabled={!mediaReady || presenterBusy || listening}
                onClick={openSpeakerConfirmation}>
                {presenterBusy || waitingToSpeak ? <LoaderCircle size={20} className="spin"/> : <ApkIcon name={thisCall.audience ?
                  'ic_rtc_request_join_audio' : microphoneEnabled ? 'ic_rtc_bottom_mute' : 'ic_rtc_bottom_mute_checked'}/>}
              </button>
              <button type="button" className="aa-hangup" title="Desligar chamada" aria-label="Desligar chamada"
                onClick={() => callControls.current?.leave()}><ApkIcon name="ic_chat_input_end_button"/></button>
            </> : liveRoom && <button type="button" className="aa-join-call" title="Entrar como ouvinte" aria-label="Entrar na chamada como ouvinte"
              disabled={listening || joining} onClick={openSpeakerConfirmation}>
              {listening ? <LoaderCircle size={19} className="spin"/> : <ApkIcon name={joinIcon}/>}
              <span>Entrar</span></button>}
          </div>
          {draft.length > 9500 && <div className="aa-length">{draft.length}/10000</div>}
        </form></div></div>
        {CallPanel && thisCall && <Suspense fallback={<div className="call-panel is-minimized"><LoaderCircle className="spin" /></div>}>
          <CallPanel call={thisCall} packet={packet} onEnd={endCall} onNotice={showNotice} minimized={callMinimized}
          onMinimize={() => setCallMinimized(true)} onRequestPresenter={openSpeakerConfirmation} controlsRef={callControls}
          mic={microphoneEnabled} connected={mediaReady} onMicrophoneState={setMicrophoneEnabled} onConnectionState={setMediaReady}
          onMediaError={setListenError} onReconnect={reconnectCallMedia} onReload={reloadInterface}
          presence={presence} ownUid={profile.uid} onRemoteAudioState={setRemoteAudioAvailable}
          onSpeakingChanged={setSpeakingIds} onMutedChanged={setRemoteMuted} speakingIds={speakingIds} mutedIds={mutedIds}
          onInvite={invite} waiting={waitingToSpeak}/></Suspense>}
      </> : <div className="welcome-space">
        <button className="icon-button mobile-back" aria-label="Ver conversas" onClick={() => setMobileChats(true)}><Menu /></button>
        <div className="aa-chat-symbol"><MessageCircle size={37} /></div>
        <h2>Suas conversas</h2><p>Escolha um chat na lista ou procure alguém para conversar.</p>
        <button className="aa-pill aa-primary" onClick={() => showNew(true)}><Plus size={18}/>Nova conversa</button>
        <button className="aa-link" onClick={() => { setLinkError(''); setLinkDialog(true); }}><Link2 size={17}/>Abrir chat por link</button>
      </div>}
    </main>
    {room && detailsOpen && visible && <RoomDetails key={key} room={room} community={community} icon={iconOf(room.chat)}
      close={closeDetails} wide={wide} inCall={!!thisCall && mediaReady} invite={invite} projection={() => chooseCall('projection')}/>}
    </div>
    {visible && room && <>
      {tool === 'coins' && <TipDialog key={key} room={room} close={dismissTool}/>}
      {tool === 'voice' && <VoiceNote key={key} title={room.title} send={sendNote} close={dismissTool} reply={reply?.author?.nickname}/>}
      {tool === 'invite' && thisCall && <InviteMembers key={key} room={room} participants={presence.flatMap(u => u.userProfile?.uid || [])} close={dismissTool}/>}
      {person && <ProfileSheet key={person.uid} person={chatPerson(person, ndcId, community?.name)} close={() => viewPerson(undefined)}/>}
    </>}
    {notice && <div className="toast" role="status"><Info size={18} />{notice}<button className="icon-button" aria-label="Fechar aviso" onClick={() => setNotice('')}><X size={16} /></button></div>}
    {newDialog && visible && <NewChat scope={listScope ?? 0} communities={communities} close={() => showNew(false)}
      opened={startDirect} byLink={() => { showNew(false); setLinkError(''); setLinkDialog(true); }}/>}
    {linkDialog && <div className="modal-scrim" onClick={() => { if (!linkBusy) setLinkDialog(false); }}><section className="modal chat-link-modal" role="dialog" aria-modal="true" aria-label="Abrir chat por link" onClick={event => event.stopPropagation()}><div className="modal-heading"><h2>Abrir chat por link</h2><button className="icon-button" aria-label="Fechar entrada por link" disabled={linkBusy} onClick={() => setLinkDialog(false)}><X /></button></div><p className="subtle">Se você ainda não participa, sua conta entrará no chat. Chats fechados continuam exigindo convite ou permissão.</p><form onSubmit={event => void enterChatByLink(event)}><label htmlFor="chat-link">Link do AltAmino</label><input id="chat-link" type="url" required maxLength={300} placeholder="https://altamino.top/p/..." value={chatLink} disabled={linkBusy} onChange={event => setChatLink(event.target.value)} />{linkError && <div className="inline-error" role="alert">{linkError}</div>}<button className="button primary" disabled={linkBusy || !chatLink.trim()}>{linkBusy ? <LoaderCircle size={18} className="spin" /> : 'Entrar e abrir chat'}</button></form></section></div>}
    {communityPicker && <div className="modal-scrim" onClick={() => setCommunityPicker(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="Escolher comunidade" onClick={e => e.stopPropagation()}><div className="modal-heading"><h2>Escolher comunidade</h2><button className="icon-button" aria-label="Fechar comunidades" onClick={() => setCommunityPicker(false)}><X /></button></div><p className="subtle">Escolha onde você quer conversar.</p><button className="community-pick" onClick={() => selectCommunity(null)}><MessageCircle size={22}/><div><b>Todas as conversas</b><small>Globais e de comunidades</small></div><ChevronRight size={18}/></button><button className="community-pick" onClick={() => selectCommunity(0)}><span className="welcome-icon"><Globe2 size={20} /></span><div><b>Chats globais</b><small>Conversas globais da sua conta</small></div><ChevronRight size={18} /></button>{communities.map(c => <button className="community-pick" key={c.ndcId} onClick={() => selectCommunity(c.ndcId)}><Avatar name={c.name} url={c.icon} /><div><b>{c.name}</b><small>{c.membersCount?.toLocaleString('pt-BR') || '0'} membros</small></div><ChevronRight size={18} /></button>)}{!communities.length && <p className="subtle">Nenhuma comunidade carregada. Confira seu vínculo no aplicativo.</p>}</section></div>}
    {settings && <div className="modal-scrim" onClick={() => setSettings(false)}><section className="modal settings-modal" role="dialog" aria-modal="true" aria-label="Preferências" onClick={e => e.stopPropagation()}><div className="modal-heading"><h2>Preferências</h2><button className="icon-button" aria-label="Fechar preferências" onClick={() => setSettings(false)}><X /></button></div><div className="settings-profile"><Avatar name={profile.nickname} url={profile.icon} profile={profile} /><div><b>{profile.nickname}</b><p className="subtle">{'Conectado ao AltAmino'}</p></div></div><button className="settings-row" onClick={() => onTheme()}>{light ? <Sun size={20} /> : <Moon size={20} />}<div><b>Aparência</b><small>{light ? 'Tema claro' : 'Tema escuro'} · clique para alternar</small></div><ChevronRight size={18} /></button><div className="compatibility-card"><ShieldCheck size={21} /><h3>Sobre esta versão</h3>{direct ? <><p>O navegador se conecta diretamente ao AltAmino. Sua sessão termina ao sair, fechar ou atualizar a aba.</p><p>A conversa aberta busca novas mensagens a cada 5 segundos enquanto estiver visível. {extension ? 'As chamadas LiveKit são experimentais. Você entra como ouvinte.' : 'Para chamadas de voz ou vídeo, use o aplicativo.'}</p></> : <><p>Este cliente independente usa sua conta do AltAmino. A senha não fica salva no servidor local.</p><p>Ao abrir uma conversa, escolha se quer ouvir a sala. As chamadas usam Agora ou LiveKit e a compatibilidade com Android ainda está em teste.</p></>}</div><button className="button logout-button" onClick={() => onLogout()}><LogOut size={17} />{'Sair da conta'}</button></section></div>}
    {presenterConfirm && <div className="modal-scrim" onClick={() => { if (!presenterBusy) setPresenterConfirm(false); }}><section className="modal call-modal" role="dialog" aria-modal="true" aria-label="Confirmar participação na chamada" onClick={event => event.stopPropagation()}><div className="modal-heading"><span className="welcome-icon"><ApkIcon name="ic_rtc_request_join_audio"/></span><button className="icon-button" aria-label="Cancelar confirmação" disabled={presenterBusy} onClick={() => setPresenterConfirm(false)}><X /></button></div><h2>Participar desta chamada?</h2><p className="subtle">{activeChat && titleOf(activeChat)}</p><div className="call-permission-note"><ShieldCheck size={20} /><div><b>{needsApproval ? 'Esta sala exige aprovação' : 'Esta sala permite entrada direta'}</b><p>{needsApproval ? 'Ao confirmar, seu pedido será enviado ao apresentador. Você continua ouvindo enquanto aguarda a liberação.' : 'Ao confirmar, você poderá participar da chamada. Depois, use o botão de microfone para escolher quando falar.'}</p></div></div><p className="microphone-privacy"><ApkIcon name="ic_voice_muted"/>Seu microfone e sua câmera permanecem desligados até você ativá-los.</p><button className="button primary" disabled={presenterBusy} onClick={() => void confirmSpeaker()}>{presenterBusy ? <LoaderCircle size={18} className="spin" /> : <>{needsApproval ? 'Solicitar participação' : 'Confirmar participação'}<ArrowRight size={17} /></>}</button></section></div>}
    {callMode && <div className="modal-scrim" onClick={() => { if (!joining) setCallMode(null); }}><section className="modal call-modal" role="dialog" aria-modal="true" aria-label="Entrar em chamada" onClick={e => e.stopPropagation()}><div className="modal-heading"><span className="welcome-icon"><ApkIcon name={callMode === 'voice' ? 'ic_rtc_channel_type_voice' : callMode === 'video' ? 'ic_rtc_channel_type_video' : 'online_category_screen_room'}/></span><button className="icon-button" aria-label="Cancelar chamada" disabled={joining} onClick={() => setCallMode(null)}><X /></button></div><h2>{startRoom ? 'Iniciar uma sala?' : 'Entrar na sala?'}</h2><p className="subtle">{activeChat && titleOf(activeChat)} · {callMode === 'voice' ? 'Chamada de voz' : callMode === 'video' ? 'Chamada de vídeo' : 'Sala de projeção'}</p><label className="checkbox-row"><input type="checkbox" checked={startRoom} onChange={e => setStartRoom(e.target.checked)} disabled={joining} /><span><b>Iniciar uma nova sala</b><small>Exige permissão do chat. Não muda as regras de entrada da sala.</small></span></label>{!startRoom && <label className="checkbox-row"><input type="checkbox" checked={audience} onChange={e => setAudience(e.target.checked)} disabled={joining} /><span><b>Entrar como ouvinte</b><small>Sem ativar microfone ou câmera.</small></span></label>}<p className="microphone-privacy"><ApkIcon name="ic_voice_muted"/>A câmera e o microfone só são ativados quando você clicar nos controles e permitir o acesso.</p><button className="button primary" disabled={joining || listening} onClick={() => void beginCall()}>{joining ? <LoaderCircle size={18} className="spin" /> : <>{startRoom ? 'Iniciar sala' : 'Entrar na sala'}<ArrowRight size={17} /></>}</button></section></div>}
  </div>;
}
