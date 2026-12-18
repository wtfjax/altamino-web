import { CommunityService } from './community-service.js';

// Simulação local, isolada de qualquer serviço e conta. Valores e pessoas fictícios.
export class PhoneService extends CommunityService {
  host = { uid: 'fixture-friend', nickname: 'Membro fictício', membershipStatus: 1, level: 3, reputation: 43 };
  second = { uid: 'fixture-second', nickname: 'Pessoa de teste', membershipStatus: 1, level: 2, reputation: 17 };
  tipped = 0;
  rings = 0;
  constructor() {
    super();
    for (const thread of [this.thread, this.other]) {
      Object.assign(thread, { uid: this.host.uid, author: this.host, membershipStatus: 1, tipInfo: { tipOptionList: [{ value: 2 }, { value: 10 }, { value: 50 }] } });
    }
    this.thread.membersSummary = [this.host, this.second, this.profile];
    this.thread.content = 'Sala de demonstração para trocar ideias sobre desenhos e ilustrações.';
  }
  async request(path, options = {}) {
    const route = new URL(path, 'https://local.invalid').pathname;
    const chatId = route.match(/\/chat\/thread\/([^/]+)\//)?.[1];
    const room = [this.thread, this.other, ...this.direct.values()].find(c => c.threadId === chatId);
    if (route.endsWith('/chat/thread/public-room/member')) return { memberList: [this.host,
      { ...this.profile, membershipStatus: 1, level: 2 }, this.second, { ...this.host, uid: 'invited', membershipStatus: 2 },
      { ...this.host, uid: 'blocked', isBlocking: true }, { ...this.host, uid: 'hidden', hidden: true },
      { ...this.host, uid: 'wrong', ndcId: 99 }], paging: {} };
    if (route.endsWith('/chat/thread/general/member')) return { memberList: [this.host, { ...this.profile, membershipStatus: 1 }] };
    if (route.endsWith('/invite-av-chat') && options.method === 'POST') { this.rings++; this.ringPath = route; return {}; }
    if (route.endsWith('/tipping') && options.method === 'POST') {
      this.coins -= options.body.coins;
      this.tipped += options.body.coins;
      this.addMessage(room.threadId, room.ndcId, null, this.profile, { type: 120, extensions: { tippingCoins: options.body.coins } });
      return { tipInfo: { tippedCoins: this.tipped } };
    }
    if (route.endsWith('/message') && options.method === 'POST' && options.body?.mediaType === 110) {
      const { type, mediaType, mediaUploadValue, replyMessageId } = options.body;
      this.clip = { type, mediaType, header: Buffer.from(mediaUploadValue, 'base64').subarray(0, 2), replyMessageId };
      return { message: this.addMessage(room.threadId, room.ndcId, null, this.profile, { type, mediaType, mediaValue: 'https://media.altamino.top/demo.aac' }) };
    }
    if (route.endsWith('/user-profile/' + this.second.uid)) return { userProfile: { ...this.second, content: 'Conta local para testes.' } };
    return super.request(path, options);
  }
}
