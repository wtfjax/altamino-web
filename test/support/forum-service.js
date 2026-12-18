// Only for local tests. No network requests, no real accounts, no persistent data.
import { EventEmitter } from 'node:events';
import { ServiceError } from '../../server/upstream.js';

const now = Date.now();
const at = seconds => new Date(now - seconds * 1000).toISOString();
const friend = { uid: 'fixture-friend', nickname: 'Membro fictício' };
const publicPost = (ndcId, index) => ({
  blogId: 'post-' + ndcId + '-' + index, ndcId, createdTime: at(60 * index + ndcId),
  title: 'Novidades da comunidade ' + ndcId, content: 'Texto de demonstração local.',
  author: { ...friend, email: 'not-forwarded' }, mediaList: [], type: 0,
  status: 0, commentsCount: 2, votesCount: 4 + index, votedValue: 0, internal: 'not-forwarded',
});
export class ForumService extends EventEmitter {
  profile = { uid: 'fixture-user', nickname: 'Teste local', private: 'not-forwarded' };
  spaces = [
    { ndcId: 12, name: 'Ilustração', membersCount: 40 },
    { ndcId: 13, name: 'Jogos', membersCount: 34 },
    { ndcId: 14, name: 'Clube por aprovação', joinType: 1 },
    { ndcId: 15, name: 'Reservada', searchable: false },
    { ndcId: 16, name: 'Arquivada', status: 1 },
    { ndcId: 17, name: 'Oculta', hidden: true },
    { ndcId: 18, name: 'Somente convite', joinType: 2 },
  ].map(s => ({ status: 0, primaryLanguage: 'pt', listedStatus: 2, joinType: 0,
    content: 'Descrição da comunidade ' + s.ndcId, tagline: 'Conteúdo de teste', internal: 'not-forwarded', ...s }));
  joined = new Set();
  calls = [];
  failNext = false;
  profilePosts = new Map();
  comments = [
    { commentId: 'root-comment', content: 'Comentário de teste', author: friend, createdTime: at(20), subcommentsCount: 1,
      subcommentsPreview: [{ commentId: 'reply', content: 'Resposta de exemplo', author: friend, createdTime: at(10) }] },
  ];
  thread = {
    threadId: 'public-room', type: 2, ndcId: 12, title: 'Sala de ilustração', latestActivityTime: at(30),
    membersCount: 3, status: 0, membershipStatus: 0, extensions: { channelType: 0 }, membersSummary: [friend],
  };
  other = {
    threadId: 'general', type: 0, ndcId: 0, title: 'Conversa de teste', latestActivityTime: at(10),
    membersCount: 2, membershipStatus: 1, extensions: { channelType: 0 }, membersSummary: [friend],
    lastMessageSummary: { content: 'Primeira mensagem de teste', author: friend },
  };
  messages = new Map();
  direct = new Map();
  closed = false;
  login() { this.joined.add(12); return this.profile; }
  connect() { this.socket = { readyState: 1 }; this.emit('status', { connected: true }); return Promise.resolve(); }
  close() { this.closed = true; this.removeAllListeners(); }
  async watchThread({ threadId }) {
    const thread = threadId === this.thread.threadId ? this.thread : this.direct.get(threadId) || this.other;
    return { thread, channelType: thread.extensions.channelType, participants: [] };
  }
  async leaveCall() {}
  async joinCall() {
    this.calls.push({ path: 'call', method: 'POST' });
    throw new ServiceError('As chamadas não estão disponíveis no teste local.', 409);
  }
  addMessage(threadId, ndcId, content, author = friend, extra = {}) {
    const list = this.messages.get(threadId) || [];
    const message = { messageId: threadId + '-' + list.length, type: 0, threadId,
      author, content, createdTime: new Date().toISOString(), ...extra };
    list.unshift(message);
    this.messages.set(threadId, list);
    const chat = threadId === this.thread.threadId ? this.thread : this.direct.get(threadId) || this.other;
    chat.lastMessageSummary = { ...message, uid: author.uid };
    chat.latestActivityTime = message.createdTime;
    if (author.uid === this.profile.uid) chat.lastReadTime = message.createdTime;
    this.emit('packet', { t: 1000, o: { threadId, ndcId, chatMessage: message } });
    return message;
  }
  cards() {
    return this.spaces.map(s => ({ ...s, membershipStatus: this.joined.has(s.ndcId) ? 1 : 0 }));
  }
  getPost(ndc, id) {
    if (!this.profilePosts.has(id)) {
      const post = publicPost(ndc, Number(id.split('-').at(-1)) || 0);
      post.blogId = id;
      if (id.endsWith('-1')) Object.assign(post, {
        title: 'Qual é o seu estilo favorito?', type: 4, endTime: at(-86400),
        polloptList: [
          { polloptId: 'option-a', title: 'Aquarela', votesCount: 2 },
          { polloptId: 'option-b', title: 'Digital', votesCount: 1 },
        ],
      });
      this.profilePosts.set(id, post);
    }
    return this.profilePosts.get(id);
  }
  async request(raw, { method = 'GET', body, raw: bytes, contentType } = {}) {
    this.calls.push({ path: raw, method, body });
    const url = new URL(raw, 'https://local.invalid');
    const [, scope, , ...parts] = url.pathname.split('/');
    const ndc = Number(scope.slice(1)) || 0;
    const route = parts.join('/');
    const start = Number(url.searchParams.get('start')) || 0;
    const size = Number(url.searchParams.get('size')) || 8;
    if (this.failNext || ndc === this.failCommunity) {
      this.failNext = false; throw new ServiceError('Serviço de teste temporariamente indisponível.', 502);
    }
    if (/^community\/(trending|popular|emerging|search|joined)$/.test(route)) {
      let communityList = this.cards();
      if (route.endsWith('/joined')) communityList = communityList.filter(c => c.membershipStatus === 1);
      if (route.endsWith('/search')) communityList = communityList.filter(c => c.name.toLowerCase().includes(url.searchParams.get('q').toLowerCase()));
      return { communityList, allItemCount: communityList.length };
    }
    if (route === 'community/info') return {
      community: this.cards().find(c => c.ndcId === ndc), isCurrentUserJoined: this.joined.has(ndc),
    };
    if (route === 'community/join' && method === 'POST') {
      this.joined.add(ndc); return { userProfile: this.profile };
    }
    if (route === 'community/membership-request' && method === 'POST') return { communityMembershipRequest: { status: 1 } };
    if (route === 'user-profile/' + friend.uid) {
      return { userProfile: { ...friend, ndcId: ndc, level: 2, reputation: 14, membersCount: 27, joinedCount: 6, visitorsCount: 9,
        content: 'Este é um perfil de demonstração local.', mediaList: [[100, 'https://media.altamino.top/example.jpg']],
        extensions: { style: { backgroundColor: '#4E5279' }, customTitles: [{ title: 'Arte', color: '#00ff00' }] } } };
    }
    if (route === 'blog' && method === 'GET' && url.searchParams.get('type') === 'user-all') {
      return { blogList: [publicPost(ndc, 0), { ...publicPost(ndc, 1), hidden: true }, { ...publicPost(ndc, 2), author: this.profile }] };
    }
    if (route === 'feed/blog-all') {
      const blogList = Array.from({ length: 15 }, (_, i) => this.getPost(ndc, 'post-' + ndc + '-' + i));
      const term = (url.searchParams.get('q') || '').toLowerCase();
      return { blogList: blogList.filter(b => b.title.toLowerCase().includes(term)).slice(start, start + size) };
    }
    if (route === 'blog' && method === 'POST') {
      const blog = { ...publicPost(ndc, 0), ...body, blogId: 'created-' + this.profilePosts.size, author: this.profile };
      this.profilePosts.set(blog.blogId, blog);
      return { blog };
    }
    if (route === 'media/upload' && method === 'POST' && bytes?.length && contentType === 'image/png') return { mediaValue: 'https://media.altamino.top/fixture.png' };
    if (route === 'flag' && method === 'POST') return {};
    if (route === 'link-resolution') return { linkInfoV2: { extensions: { linkInfo: {
      objectId: body.objectId, ndcId: ndc, shortCode: this.linkCode ?? 'Test0123',
    } } } };
    if (parts[0] === 'blog') {
      const blog = this.getPost(ndc, parts[1]);
      if (parts.length === 2) return { blog };
      if (parts[2] === 'vote') {
        const vote = method === 'DELETE' ? 0 : body.value;
        blog.votesCount += Math.sign(vote) - Math.sign(blog.votedValue);
        blog.votedValue = vote; return {};
      }
      if (parts[2] === 'poll' && method === 'POST') {
        for (const opt of blog.polloptList) {
          if (opt.votedValue) opt.votesCount--;
          opt.votedValue = opt.polloptId === parts[4] ? 1 : 0; opt.votesCount += opt.votedValue;
        }
        return { blog };
      }
      if (parts[2] === 'comment') {
        if (method === 'POST') {
          const comment = { commentId: 'new-comment-' + this.calls.length, author: this.profile, content: body.content, createdTime: at(0) };
          if (body.respondTo) {
            this.comments.at(-1).subcommentsCount++;
            this.comments.at(-1).subcommentsPreview.push(comment);
          } else this.comments.unshift(comment);
          blog.commentsCount++; return { comment };
        }
        return { commentList: parts[3] ? this.comments.at(-1).subcommentsPreview : this.comments };
      }
    }
    if (route === 'user-profile/search') {
      const all = [
        { ...friend, aminoId: 'exemplo', private: 'not-forwarded' },
        { uid: 'local-2', nickname: 'Membro de teste', aminoId: 'segundo' },
        { ...this.profile }, { ...friend, uid: 'invisible', needHidden: true },
        { ...friend, uid: 'inactive', status: 9 },
      ];
      return { userProfileList: all.filter(p => p.nickname.toLowerCase().includes(url.searchParams.get('q').toLowerCase())) };
    }
    if (route === 'chat/thread' && method === 'POST') {
      const threadId = 'direct-' + ndc + '-' + body.inviteeUids[0];
      const chat = { ...this.other, threadId, ndcId: ndc, title: null, membersSummary: [this.profile], lastMessageSummary: null };
      this.direct.set(threadId, chat);
      this.messages.set(threadId, []);
      return { thread: chat };
    }
    if (route === 'chat/thread') {
      const type = url.searchParams.get('type');
      if (type === 'exist-single') {
        const id = url.searchParams.get('q');
        const row = ndc === 0 && id === friend.uid ? this.other : this.direct.get('direct-' + ndc + '-' + id);
        if (!row) throw new ServiceError('Conversa ainda não existe', 502, 1600);
        return { threadList: [row] };
      }
      if (type === 'public-all') return { threadList: [this.thread, this.other] };
      const all = [this.other, this.thread, ...this.direct.values()].filter(c => c.membershipStatus === 1);
      return { threadList: type === 'joined-me' ? all.filter(c => c.ndcId === ndc) : all };
    }
    if (route.startsWith('chat/thread/')) {
      const thread = parts[2] === this.thread.threadId ? this.thread : this.direct.get(parts[2]) || this.other;
      if (parts.length === 3) return { thread };
      if (parts[3] === 'member' && method === 'POST') { thread.membershipStatus = 1; return { membershipStatus: 1 }; }
      if (parts[3] === 'mark-as-read' && method === 'POST') {
        thread.lastReadTime = body.createdTime; return { lastReadTime: thread.lastReadTime };
      }
      if (parts[3] === 'message' && method === 'POST') {
        const message = this.addMessage(thread.threadId, ndc, body.content, this.profile);
        if (this.onMessage) this.onMessage(thread, message);
        return { message };
      }
      if (parts[3] === 'message') return { messageList: this.messages.get(thread.threadId) || [
        { messageId: 'initial', content: 'Primeira mensagem de teste', type: 0, author: friend, createdTime: at(35) },
      ] };
    }
    if (parts[0] === 'sticker-collection') return { stickerCollectionList: [] };
    throw new ServiceError('Rota ausente na simulação', 404);
  }
}
