import { HttpClient, ServiceError } from '../server/http-client.js';
import { createDeviceId, scope, identifier } from '../server/protocol.js';

// No socket emulation. Browser fetch goes directly to the AltAmino origin.
// Never attach authorization to media downloads or to links provided by users.
export class BrowserClient extends HttpClient {
  constructor(fetchImpl = globalThis.fetch.bind(globalThis)) {
    super();
    this.fetch = fetchImpl;
    this.deviceId = createDeviceId();
    this.sid = this.profile = this.auid = null;
    this.closed = false;
    this.connection = new AbortController();
  }
  requestSignal() {
    const signal = AbortSignal.timeout(20000);
    return typeof AbortSignal.any === 'function' ? AbortSignal.any([this.connection.signal, signal]) : signal;
  }
  async watchThread({ ndcId, threadId }) {
    const { thread } = await this.request(scope(ndcId) + '/chat/thread/' + identifier(threadId));
    if (!thread || thread.threadId !== threadId || thread.status || thread.membershipStatus !== 1) {
      throw new ServiceError('Esta conversa não está disponível para a sua conta.', 403);
    }
    return { thread, channelType: thread.extensions?.channelType ?? 0, participants: [] };
  }
  close() {
    this.closed = true;
    this.connection.abort();
    this.sid = this.profile = this.auid = this.deviceId = null;
  }
}
