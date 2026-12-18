import { EventEmitter } from 'events';
import { createDeviceId, signMessage, scope, rtcCredentials, presenterPolicy, WS_TYPES } from './protocol.js';

import { HttpClient, ServiceError } from './http-client.js';
export class RealtimeClient extends EventEmitter {
  constructor({ fetchImpl = globalThis.fetch.bind(globalThis), WebSocketImpl, rtcTransport = 'livekit' } = {}) {
    super();
    this.fetch = fetchImpl;
    this.WebSocket = WebSocketImpl;
    this.rtcTransport = rtcTransport === 'native' ? 'native' : 'livekit';
    this.deviceId = createDeviceId();
    this.sid = null;
    this.profile = null;
    this.auid = null;
    this.channels = new Map();
    this.pending = new Map();
    this.socket = null;
    this.connecting = null;
    this.activeCall = null;
    this.closed = false;
    this.watchQueue = Promise.resolve();
    this.watchedThread = null;
    this.watchedSocket = null;
    this.reconnectAttempt = 0;
    this.presenterQueue = Promise.resolve();
    this.approvals = new Map();
  }

  headers() { return HttpClient.prototype.headers.call(this); }
  request(path, options) { return HttpClient.prototype.request.call(this, path, options); }
  login(email, password) { return HttpClient.prototype.login.call(this, email, password); }

  async connect() {
    if (this.closed) throw new ServiceError('Sessão encerrada.', 401);
    if (this.socket?.readyState === 1) return;
    if (this.connecting) return this.connecting;
    if (!this.sid) throw new ServiceError('Entre na sua conta.', 401);
    this.connecting = this.openSocket();
    try { await this.connecting; }
    catch (error) { this.scheduleReconnect(); throw error; }
    finally { this.connecting = null; }
  }

  scheduleReconnect() {
    if (this.closed || !this.sid || this.reconnectTimer) return;
    const delay = Math.min(30000, 2000 * 2 ** this.reconnectAttempt++);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch(() => {});
    }, delay);
    this.reconnectTimer.unref?.();
  }

  async openSocket() {
    let lastError;
    for (const host of ['ws1.altamino.top', 'ws2.altamino.top', 'ws3.altamino.top']) {
      if (this.closed) throw new ServiceError('Sessão encerrada.', 401);
      const signbody = `${this.deviceId}|${Date.now()}`;
      const headers = { ...this.headers(), 'NDC-MSG-SIG': signMessage(signbody) };
      const socket = new this.WebSocket(`wss://${host}/?signbody=${encodeURIComponent(signbody)}`, {
        headers, handshakeTimeout: 8000, maxPayload: 2 * 1024 * 1024,
      });
      this.socket = socket;
      socket.on('message', bytes => { if (this.socket === socket && !this.closed) this.onPacket(bytes); });
      socket.on('error', () => {});
      socket.on('close', () => {
        if (this.socket !== socket) return;
        const callInterrupted = Boolean(this.activeCall);
        this.socket = null;
        for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new ServiceError('Conexão em tempo real interrompida.')); }
        this.pending.clear();
        clearInterval(this.heartbeat);
        clearInterval(this.transportHeartbeat);
        this.watchedSocket = null;
        this.activeCall = null;
        this.approvals.clear();
        if (!this.closed) { this.emit('status', { connected: false, callInterrupted }); if (!this.connecting) this.scheduleReconnect(); }
      });
      try {
        await new Promise((resolve, reject) => {
          socket.once('open', resolve);
          socket.once('error', reject);
          socket.once('close', () => reject(new Error('Conexão fechada.')));
        });
        if (this.closed) { socket.close(); throw new ServiceError('Sessão encerrada.', 401); }
        clearTimeout(this.reconnectTimer); this.reconnectTimer = null; this.reconnectAttempt = 0;
        clearInterval(this.transportHeartbeat);
        this.transportHeartbeat = setInterval(() => this.rpc('ping').catch(() => {}), 15000);
        this.transportHeartbeat.unref?.();
        this.emit('status', { connected: true });
        return;
      } catch (error) { lastError = error; socket.terminate(); }
    }
    throw new ServiceError('Não foi possível abrir a conexão em tempo real do AltAmino.', 502, lastError?.code);
  }

  onPacket(bytes) {
    let packet;
    try { packet = JSON.parse(bytes.toString()); } catch { return; }
    if (!packet || typeof packet !== 'object') return;
    const id = String(packet.o?.id ?? packet.id ?? '');
    const pending = this.pending.get(id);
    const exception = packet.o?.exception;
    if (pending && (packet.t === pending.expected || packet.t === 1 || exception)) {
      clearTimeout(pending.timer);
      this.pending.delete(id);
      if (packet.t === 1 || exception) {
        pending.reject(new ServiceError(String(exception?.message || packet.o?.message || 'O serviço recusou esta ação.').slice(0, 350), 502, exception?.code || packet.o?.code));
      } else pending.resolve(packet.o || {});
    }
    if (packet.o?.threadId && [102, 111].includes(packet.t)) {
      this.channels.set(packet.o.threadId, { ...this.channels.get(packet.o.threadId), ...packet.o });
    }
    if (packet.t === 130 && packet.o?.threadId) this.approvals.set(packet.o.threadId, Date.now() + 5 * 60_000);
    if (packet.t === 128 && this.activeCall?.threadId === packet.o?.threadId && packet.o?.joinRole !== 1) {
      this.activeCall.audience = true; this.activeCall.role = 2; this.activeCall.presenterRequested = false;
    }
    // Tokens RTC nunca são transmitidos pelo canal de eventos.
    if (![200, 201, 117].includes(packet.t) && !pending) this.emit('packet', packet);
  }

  async rpc(action, object = {}) {
    const types = WS_TYPES[action];
    if (!types) throw new ServiceError('Ação desconhecida.', 400);
    await this.connect();
    const id = globalThis.crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new ServiceError('O serviço não respondeu a tempo.'));
      }, 12000);
      this.pending.set(id, { resolve, reject, timer, expected: types[1] });
      this.socket.send(JSON.stringify({ t: types[0], o: { ...object, id } }), error => {
        if (!error) return;
        clearTimeout(timer); this.pending.delete(id);
        reject(new ServiceError('Não foi possível enviar o comando.'));
      });
    });
  }

  async joinCall({ ndcId, threadId, mode, start = false, audience = false }) {
    if (this.joining) throw new ServiceError('Já há uma entrada em sala em andamento.', 409);
    this.joining = true;
    try {
      return await this.performJoin({ ndcId, threadId, mode, start, audience });
    } finally { this.joining = false; }
  }

  readCredentials(value) { return rtcCredentials(value); }

  async performJoin({ ndcId, threadId, mode, start = false, audience = false }) {
    if (this.activeCall) await this.leaveCall();
    const address = { ndcId, threadId };
    const response = await this.request(`${scope(ndcId)}/chat/thread/${threadId}`);
    const thread = response.thread;
    if (!thread?.threadId) throw new ServiceError('O serviço não retornou os dados desta conversa.');
    if (thread.threadId !== threadId || thread.status || (thread.ndcId != null && thread.ndcId !== ndcId) || (thread.membershipStatus != null && thread.membershipStatus !== 1)) throw new ServiceError('Esta sala não está disponível para a sua conta.', 403);
    try {
      await this.rpc('join', address);
      const channelType = { voice: 1, video: 4, projection: 5 }[mode];
      if (start) await this.rpc('channel', { ...address, channelType });
      else if (![channelType, ...(mode === 'voice' ? [3] : [])].includes(this.channels.get(threadId)?.channelType ?? thread.extensions?.channelType ?? thread.channelType ?? 0)) {
        throw new ServiceError('Não há uma chamada deste tipo ativa. Use “Iniciar sala” se você tiver permissão.', 409);
      }
      const role = await this.rpc('role', { ...address, joinRole: audience ? 2 : 1 });
      const rtc = await this.rpc('token', address);
      if (typeof rtc.channelKey !== 'string' || !rtc.channelKey) {
        throw new ServiceError('O serviço não enviou uma credencial de chamada compatível.');
      }
      let credentials;
      try { credentials = this.readCredentials(rtc); }
      catch (error) { throw new ServiceError(error.message); }
      const policy = presenterPolicy(thread, this.profile?.uid);
      this.activeCall = {
        ...address, ...credentials, mode, audience, presenterPolicy: policy, presenterRequested: false,
        // O serviço continua sendo a autoridade sobre toda alteração de playlist.
        canManageProjection: Boolean(thread.uid === this.profile?.uid || thread.author?.uid === this.profile?.uid || thread.extensions?.coHost?.includes(this.profile?.uid)),
        participants: this.channels.get(threadId)?.userList || [],
        role: role.user?.joinRole ?? (audience ? 2 : 1),
      };
      return { ...this.activeCall };
    } catch (error) {
      await this.rpc('leave', address).catch(() => {});
      throw error;
    }
  }

  async leaveCall() {
    const call = this.activeCall;
    this.activeCall = null;
    clearInterval(this.heartbeat);
    if (call && this.socket?.readyState === 1) {
      if (call.presenterRequested) await this.rpc('waitCancel', { ndcId: call.ndcId, threadId: call.threadId }).catch(() => {});
      await this.rpc('leave', { ndcId: call.ndcId, threadId: call.threadId });
    }
  }

  async renewCall() {
    if (!this.activeCall) throw new ServiceError('Nenhuma chamada ativa.', 409);
    const credentials = this.readCredentials(await this.rpc('token', { ndcId: this.activeCall.ndcId, threadId: this.activeCall.threadId }));
    Object.assign(this.activeCall, credentials);
    return credentials;
  }

  requireCall(address) {
    const call = this.activeCall;
    if (!call || call.threadId !== address.threadId || call.ndcId !== address.ndcId) throw new ServiceError('A sala mudou. Abra a confirmação novamente.', 409);
    return call;
  }

  requestPresenter(address, acceptApproved = false) {
    const task = this.presenterQueue.catch(() => {}).then(async () => {
      const call = this.requireCall(address);
      if (!call.audience) return { status: 'presenter', call: { ...call } };
      const { thread } = await this.request(`${scope(call.ndcId)}/chat/thread/${call.threadId}`);
      if (this.activeCall !== call) throw new ServiceError('A sala mudou.', 409);
      const policy = presenterPolicy(thread, this.profile.uid); call.presenterPolicy = policy;
      const approved = (this.approvals.get(call.threadId) || 0) > Date.now();
      if (acceptApproved && (!approved || !call.presenterRequested)) throw new ServiceError('Não há aprovação pendente para esta participação.', 409);
      if (policy.requiresApproval && !approved) {
        call.presenterRequested = true;
        try { await this.rpc('waitJoin', address); }
        catch (error) { call.presenterRequested = false; throw error; }
        return { status: 'waiting', policy };
      }
      await this.rpc('role', { ...address, joinRole: 1 });
      this.approvals.delete(call.threadId);
      if (this.activeCall !== call) throw new ServiceError('A sala mudou.', 409);
      let credentials;
      try { credentials = this.readCredentials(await this.rpc('token', address)); }
      catch (error) {
        if (this.activeCall === call) { await this.rpc('role', { ...address, joinRole: 2 }).catch(() => {}); call.presenterRequested = false; }
        throw error;
      }
      if (this.activeCall !== call) throw new ServiceError('A sala mudou.', 409);
      Object.assign(call, credentials, { audience: false, role: 1, presenterRequested: false });
      this.approvals.delete(call.threadId);
      return { status: 'presenter', call: { ...call } };
    });
    this.presenterQueue = task.catch(() => {});
    return task;
  }

  async cancelPresenter(address) {
    const call = this.requireCall(address);
    call.presenterRequested = false; this.approvals.delete(call.threadId);
    await this.rpc('waitCancel', address);
  }

  watchThread(address) {
    const task = this.watchQueue.catch(() => {}).then(() => this.attachWatch(address));
    this.watchQueue = task.catch(() => {});
    return task;
  }

  async attachWatch({ ndcId, threadId }) {
    const { thread } = await this.request(`${scope(ndcId)}/chat/thread/${threadId}`);
    await this.connect();
    const previous = this.watchedThread;
    if (previous?.threadId !== threadId || previous.ndcId !== ndcId || this.watchedSocket !== this.socket) {
      if (previous && previous.threadId !== this.activeCall?.threadId && this.watchedSocket === this.socket) await this.rpc('leave', previous);
      await this.rpc('join', { ndcId, threadId });
      this.watchedThread = { ndcId, threadId }; this.watchedSocket = this.socket;
    }
    const users = await this.rpc('users', { ndcId, threadId });
    return { thread, channelType: this.channels.get(threadId)?.channelType ?? thread?.extensions?.channelType ?? 0, participants: users.userList || [] };
  }

  close() {
    this.closed = true;
    this.emit('closed');
    clearInterval(this.heartbeat);
    clearInterval(this.transportHeartbeat);
    clearTimeout(this.reconnectTimer);
    if (this.activeCall && this.socket?.readyState === 1) {
      this.socket.send(JSON.stringify({ t: 103, o: { ndcId: this.activeCall.ndcId, threadId: this.activeCall.threadId, id: globalThis.crypto.randomUUID() } }));
    }
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new ServiceError('Sessão encerrada.', 401)); }
    this.pending.clear();
    this.socket?.close();
    this.sid = null; this.auid = null; this.profile = null; this.activeCall = null;
    this.channels.clear();
    this.approvals.clear();
    this.removeAllListeners();
  }
}
