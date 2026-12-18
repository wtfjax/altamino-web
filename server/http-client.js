import { signMessage } from './protocol.js';

const API = 'https://service.altamino.top/api/v1';

export class ServiceError extends Error {
  constructor(message, status = 502, code = undefined) {
    super(message); this.status = status; this.code = code;
  }
}

// Pure HTTP methods shared by the optional Node client and the tab's worker.
export class HttpClient {
  headers() {
    return {
      NDCDEVICEID: this.deviceId,
      NDCLANG: 'pt',
      'Accept-Language': 'pt-BR',
      // O APK 3.4.33730 envia este cabeçalho; seus participantes usam a ponte LiveKit.
      ...(this.rtcTransport === 'livekit' ? { 'X-Kioraa-RTC': 'livekit/1' } : {}),
      'X-AltAmino-Reactions': '1',
      ...(this.sid ? { NDCAUTH: `sid=${this.sid}`, AUID: this.auid || this.profile?.uid } : {}),
    };
  }

  async request(path, { method = 'GET', body, raw, contentType } = {}) {
    if (!/^\/(?:g|x\d+)\/s(?:\/|$)/.test(path) || path.includes('..')) {
      throw new ServiceError('Rota inválida.', 400);
    }
    if (this.closed) throw new ServiceError('Sessão encerrada.', 401);
    const data = raw || (body ? JSON.stringify({ ...body, timestamp: Date.now() }) : undefined);
    const headers = this.headers();
    if (data !== undefined) {
      headers['Content-Type'] = contentType || 'application/json; charset=utf-8';
      headers['NDC-MSG-SIG'] = signMessage(data);
    }
    let response;
    try {
      response = await this.fetch(API + path, {
        method, headers, body: data, redirect: 'error', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', signal: this.requestSignal?.() ?? AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceError('Não foi possível conectar ao serviço do AltAmino. Tente novamente.');
    }
    const text = await response.text();
    const maintenance = () => new ServiceError('O AltAmino está em manutenção. Tente novamente em alguns minutos.', 503);
    let result;
    try { result = JSON.parse(text); } catch {
      if (response.status === 503) throw maintenance();
      throw new ServiceError('O serviço retornou uma resposta inesperada.');
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new ServiceError('Resposta inválida do AltAmino.');
    const code = Number(result['api:statuscode'] || 0);
    if (!response.ok || code !== 0) {
      // Nunca repassar o corpo completo: autenticação pode conter dados sensíveis.
      const message = typeof result['api:message'] === 'string'
        ? result['api:message'].slice(0, 350) : 'O AltAmino recusou a solicitação.';
      if (response.status === 503 || /^maintenance\b|servers are being upgraded/i.test(message)) throw maintenance();
      throw new ServiceError(message, path.endsWith('/auth/login') || code === 105 ? 401 : 502, code || response.status);
    }
    return result;
  }

  async login(email, password) {
    const data = await this.request('/g/s/auth/login', {
      method: 'POST', body: {
        email, secret: `0 ${password}`, deviceID: this.deviceId,
        clientType: 100, action: 'normal', v: 2,
      },
    });
    if (!data.sid || !data.userProfile?.uid) {
      throw new ServiceError('O serviço não devolveu uma sessão válida. Pode ser necessário concluir a verificação no aplicativo.');
    }
    if (this.closed) throw new ServiceError('Sessão encerrada.', 401);
    this.sid = data.sid;
    this.profile = data.userProfile;
    this.auid = data.auid || data.userProfile.uid;
    return this.profile;
  }
}
