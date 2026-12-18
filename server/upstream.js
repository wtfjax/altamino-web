import WebSocket from 'ws';
import { RealtimeClient } from './realtime.js';
export { ServiceError } from './http-client.js';

// Valor retornado por ApiService.userAgent no próprio APK.
const USER_AGENT = 'Apple iPhone13,1 iOS v16.5 Main/3.20.0';

export class AltAmino extends RealtimeClient {
  constructor(options = {}) { super({ WebSocketImpl: WebSocket, ...options }); }
  headers() { return { ...super.headers(), 'User-Agent': USER_AGENT }; }
}
