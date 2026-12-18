import { ForumService } from './forum-service.js';
import { ServiceError } from '../../server/upstream.js';

// Controlled, disposable responses for local verification. Never uses an upstream account.
export class CommunityService extends ForumService {
  coins = 970.25;
  plus = 0;
  basePrice = 500;
  activated = new Map();
  owned = new Set(['frame-a', 'bubble-a', 'bubble-b']);
  sequence = [];
  movementLog = [
    { createdTime: '2026-12-03T16:10:00Z', changedCoins: -30, originCoinsFloat: -29.75,
      extData: { description: 'Compra de teste', subtitle: 'Balão de exemplo', objectDeeplinkUrl: 'not-forwarded' } },
    { createdTime: '2026-12-01T10:02:01Z', changedCoins: 1000, extData: { description: 'Crédito de teste' } },
  ];
  constructor() {
    super();
    this.spaces[0].configuration = {
      page: { customList: [{ id: 'gallery', url: 'ndc://catalog', alias: 'Enciclopédia' }] },
      appearance: { homePage: { navigation: ['guidelines', { id: 'featured-default', isStartPage: true },
        'post-latest-feed', 'chat-public-chats', 'gallery', 'topic-categories-default'] } },
      module: {
        featured: { layout: 3, memberEnabled: true, postEnabled: true, publicChatRoomEnabled: true },
        ranking: { enabled: true, rankingTable: [
          { level: 1, reputation: 0, title: 'Leitor' }, { level: 2, reputation: 5, title: 'Desenhista' },
          { level: 3, reputation: 25, title: 'Artista' },
        ] },
      },
    };
    this.spaces[0].themePack = { themeColor: '#174530' };
    this.spaces[1].configuration = { appearance: { homePage: { navigation: ['post-latest-feed'] } }, module: { ranking: { enabled: false } } };
  }
  catalog(frames, id, thread) {
    const items = frames ? [['frame-b', 'Noite estrelada', this.basePrice], ['frame-a', 'Fitas', 200], ['frame-c', 'Brisa', 0]]
      : [['bubble-a', 'Nuvem', 100], ['bubble-b', 'Aurora', 100], ['bubble-c', 'Órbita', 1100]];
    return items.map(([key, name, price]) => ({
      [frames ? 'frameId' : 'bubbleId']: key, name, status: 0, availableNdcIds: [id], internal: 'not-forwarded',
      restrictionInfo: { restrictType: price ? 4 : 1, restrictValue: price, discountStatus: key === 'frame-b' ? 1 : 0,
        discountValue: key === 'frame-b' ? 10 : 0, availableDuration: key === 'frame-b' ? 86400 : null },
      ownershipInfo: this.owned.has(key) ? { ownershipStatus: 1, expiredTime: null, secret: 'not-forwarded' } : null,
      isActivated: frames ? this.activated.get('frame' + id) === key :
        (this.activated.get(id + ':' + thread) || this.activated.get('bubble' + id)) === key,
    }));
  }
  wrap(obj) {
    return { refObjectId: obj.frameId || obj.bubbleId, refObjectType: obj.frameId ? 122 : 116, refObject: obj, private: 'not-forwarded' };
  }
  async request(raw, options = {}) {
    const { method = 'GET', body } = options;
    const url = new URL(raw, 'https://local.invalid');
    const [, space, , ...parts] = url.pathname.split('/');
    const id = Number(space.slice(1)) || 0;
    const route = parts.join('/');
    const start = Number(url.searchParams.get('start')) || 0;
    const size = Number(url.searchParams.get('size')) || 20;
    const slice = list => list.slice(start, start + size);
    const person = { ...this.profile, ndcId: id, level: 2, reputation: 16.7, accountMembershipStatus: this.plus };
    const call = { path: raw, method, body };
    this.sequence.push(call);
    if (route === 'wallet') return { wallet: { totalCoins: Math.trunc(this.coins), totalCoinsFloat: this.coins, meta: 'not-forwarded' } };
    if (route === 'wallet/coin/history') return { coinHistoryList: slice(this.movementLog), allItemCount: this.movementLog.length };
    if (route === 'user-profile/' + this.profile.uid) {
      const active = this.activated.get('frame' + id);
      return { userProfile: { ...person, avatarFrame: active ? { frameId: active } : null } };
    }
    if (route === 'user-profile') {
      const userProfileList = url.searchParams.get('type') === 'recent' ? [
        { ...person, nickname: 'Exemplo' }, { ...person, nickname: 'Visitante', level: 1, reputation: 0 },
        { ...person, nickname: 'Oculto', hidden: true }, { ...person, nickname: 'Outra', ndcId: 24 },
      ] : [];
      return { userProfileList };
    }
    if (route === 'feed/featured') return { featuredList: slice([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({
      ndcId: id, hidden: i === 6, isBlocked: i === 7,
      refObject: { ...this.getPost(id, 'post-' + id + '-' + i), author: person, extensions: { featuredType: i < 3 ? 2 : 1 } },
    }))) };
    if (route === 'feed/featured-more') return { blogList: [this.getPost(id, 'post-' + id + '-8')] };
    if (route === 'live-layer/speed-dial-public') return { threadList: [this.thread, this.other,
      { ...this.thread, threadId: 'filtered', type: 0 }, { ...this.thread, threadId: 'hidden', hidden: true }] };
    if (route === 'community/guideline') return { communityGuideline: { content: 'Leia as diretrizes locais', raw: 'not-forwarded' } };
    if (route === 'community/official-guideline') return { officialGuideline: { content: 'Diretrizes gerais' } };
    if (route === 'item-category') return { itemCategoryList: [{ categoryId: 'cat-a', label: 'Obras', itemsCount: 1 },
      { categoryId: 'secret', hidden: true, label: 'not-forwarded' }], allEntriesItemCategory: { categoryId: 'all', itemsCount: 1 } };
    if (route === 'item-category/cat-a/list' || route === 'item-category/all/list') return { itemList: [{ itemId: 'wiki-1', label: 'Aquarela', author: person }] };
    if (route === 'blog-category') return { blogCategoryList: [] };
    if (route === 'store/items') return { storeItemList: slice(this.catalog(url.searchParams.get('sectionGroupId') === 'avatar-frame', id)).map(o => this.wrap(o)) };
    if (route === 'store/purchase') {
      const frames = body.objectType === 122;
      const item = this.catalog(frames, id).find(o => (o.frameId || o.bubbleId) === body.objectId);
      if (!item || this.owned.has(body.objectId)) throw new ServiceError('Transação duplicada', 409);
      const price = this.plus && item.restrictionInfo.discountStatus ? item.restrictionInfo.discountValue : item.restrictionInfo.restrictValue;
      if (this.coins < price) throw new ServiceError('Saldo insuficiente', 409);
      this.coins -= price;
      this.movementLog.unshift({ originCoinsFloat: -price, extData: { description: item.name } });
      this.owned.add(body.objectId);
      return { storeItem: this.wrap({ ...item, ownershipInfo: { ownershipStatus: 1 } }) };
    }
    if (route === 'avatar-frame/apply') {
      if (!this.ignore) this.activated.set('frame' + id, body.frameId);
      return {};
    }
    if (route === 'chat/thread/apply-bubble') {
      if (!this.ignore) {
        if (body.applyToAll) for (const k of this.activated.keys()) if (k.startsWith(id + ':')) this.activated.delete(k);
        this.activated.set(body.threadId ? id + ':' + body.threadId : 'bubble' + id, body.bubbleId || '85045ed8-b05b-40de-907e-ec886889d086');
      }
      return {};
    }
    if (route === 'avatar-frame') return { avatarFrameList: slice(this.catalog(true, id).filter(o => o.ownershipInfo)) };
    if (route === 'chat/chat-bubble') {
      const thread = url.searchParams.get('threadId');
      return { chatBubbleList: slice(this.catalog(false, id, thread).filter(o => o.ownershipInfo)),
        currentSelectedBubbleId: this.activated.get(id + ':' + thread) || this.activated.get('bubble' + id) || null };
    }
    if (route.startsWith('avatar-frame/')) return { avatarFrame: this.catalog(true, id).find(o => o.frameId === parts[1]) };
    if (route.startsWith('chat/chat-bubble/')) return { chatBubble: this.catalog(false, id).find(o => o.bubbleId === parts[2]) };
    return super.request(raw, options);
  }
}
