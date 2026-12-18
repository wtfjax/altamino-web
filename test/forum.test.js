import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextBatch } from '../src/forum/paging.js';
import { ServiceError } from '../server/upstream.js';
import { mediaUrl, rankPosts, postCard, commentCard, spaceCard } from '../server/forum-model.js';
import { setup } from './support/setup.js';

const path = '/posts/12/post-12-0';

test('Catálogo público omite espaços ocultos e informações pessoais, pesquisa e reaproveita leituras concorrentes', async t => {
  const { get, guest } = await setup(t);
  assert.deepEqual(await get('/viewer'), { profile: null });
  const [a, b] = await Promise.all([get('/discover'), get('/discover')]);
  assert.deepEqual(a, b);
  assert.equal(a.total, 3);
  assert.deepEqual(a.communities.map(c => c.ndcId), [12, 13, 14]);
  assert.equal(guest.calls.length, 1);
  assert.equal((await get('/discover?q=Jogos')).communities.length, 1);
  assert.equal((await get('/spaces/14')).community.description, '');
  await get('/spaces/15', 404);
  await get('/spaces/17', 404);
  await get('/spaces/18', 404);
  await get('/feed?ndcId=14', 403);
  assert.ok(!guest.calls.some(c => c.path.startsWith('/x14/s/feed')));
  await get('/feed?source=joined', 401);
  await get('/communities', 401);
  await get('/spaces/12/chats', 401);
  assert.ok(guest.calls.every(c => c.method === 'GET'));
});

test('Filtros, tipos, endereços e limites são verificados antes das consultas', async t => {
  const { get, guest } = await setup(t);
  for (const p of ['/discover?language=zz', '/discover?kind=x', '/discover?q=a&q=b', '/discover?q=' + 'b'.repeat(101),
    '/discover?cursor=%0D', '/feed?ndcId=0', '/feed?sort=random', '/feed?source=all', '/feed?start=-1',
    '/feed?start=10001', '/feed?ndcId=2e8', '/spaces/ab', '/posts/xyz/foo', '/posts/12/post%2Fsub']) {
    await get(p, 400);
  }
  assert.equal(guest.calls.length, 0);
});

test('Feed ordena cada página, mantém resultados parciais e permite nova tentativa após falha', async t => {
  const { guest, get } = await setup(t);
  const fresh = await get('/feed?sort=new');
  assert.equal(fresh.posts.length, 16);
  assert.equal(fresh.more, true);
  const top = await get('/feed?sort=top');
  assert.equal(top.posts[0].votes, 11);
  assert.equal(guest.calls.filter(c => c.path.includes('/feed/')).length, 2);
  const next = await get('/feed?sort=new&start=' + fresh.next);
  assert.equal(next.posts.length, 14);
  assert.equal(next.more, false);
  assert.ok(!fresh.posts.some(p => next.posts.some(n => n.id === p.id)));
  guest.failCommunity = 13;
  const some = await get('/feed?q=Novidades');
  assert.equal(some.partial, true);
  assert.ok(some.posts.every(p => p.community.ndcId === 12));
  guest.failCommunity = null;
  assert.equal((await get('/feed?q=Novidades')).partial, false);
  guest.failNext = true;
  await get('/feed?ndcId=12&q=absent', 502);
  assert.deepEqual((await get('/feed?ndcId=12&q=absent')).posts, []);
});

test('Leitura de post e comentários permite prévia pública mas protege respostas completas e modificações', async t => {
  const { get, post, guest } = await setup(t);
  assert.equal((await get(path)).post.community.name, 'Ilustração');
  const { comments } = await get(path + '/comments');
  assert.equal(comments[0].preview[0].id, 'reply');
  await get(path + '/comments/root-comment', 401);
  for (const route of ['/posts/12', path + '/comments', path + '/vote', path + '/poll', path + '/link', '/spaces/13/join',
    '/spaces/12/chats/public-room/open', '/chats/general/messages']) await post(route, {}, 401);
  assert.ok(guest.calls.every(c => c.method === 'GET'));
});

test('Sessão autenticada separa o cache, exige confirmação de origem e expira ao sair', async t => {
  const { get, post, login, user } = await setup(t);
  assert.equal((await get(path)).community.joined, false);
  const { profile } = await login();
  assert.equal(profile.nickname, 'Teste local');
  assert.equal((await get('/viewer')).profile.uid, profile.uid);
  assert.equal((await get(path)).community.joined, true);
  assert.equal((await get(path, 200, { anonymous: true })).community.joined, false);
  assert.equal((await get('/feed?source=joined')).sources.length, 1);
  await post(path + '/vote', { vote: 1 }, 403, { forge: true });
  await post(path + '/comments', { content: 'Teste' }, 403, { from: 'https://outro.invalid' });
  assert.ok(user.calls.every(c => c.method === 'GET'));
  await post('/auth/logout', {});
  assert.equal(user.closed, true);
  assert.deepEqual(await get('/viewer'), { profile: null });
  assert.equal((await get(path)).community.joined, false);
  await post('/posts/12', { title: 'Teste' }, 401);
});

test('Uma falha de autenticação no serviço invalida a sessão, mesmo em feed combinado', async t => {
  const { get, user, login } = await setup(t);
  await login();
  const request = user.request.bind(user);
  user.request = (route, opts) => {
    if (route.includes('/x13/s/feed')) throw new ServiceError('Sessão expirada', 401);
    return request(route, opts);
  };
  await get('/feed', 401);
  assert.equal(user.closed, true);
  assert.deepEqual(await get('/viewer'), { profile: null });
});

test('Entrada em comunidade exige ação correspondente e distingue solicitação de aprovação', async t => {
  const { post, login, get, user } = await setup(t);
  await login();
  assert.equal((await get('/communities')).communities.length, 1);
  await post('/posts/13', { title: 'Teste' }, 403);
  await post('/posts/13/post-13-0/vote', { vote: 1 }, 403);
  await post('/spaces/13/join', { action: 'request' }, 409);
  await post('/spaces/14/join', { action: 'join' }, 409);
  assert.ok(user.calls.every(c => c.method === 'GET'));
  assert.equal((await post('/spaces/13/join', { action: 'join' })).joined, true);
  assert.equal((await get('/spaces/13')).community.joined, true);
  assert.equal((await get('/communities')).communities.length, 2);
  assert.deepEqual(await post('/spaces/14/join', { action: 'request', message: 'Oi' }), { joined: false, pending: true });
  await get('/feed?ndcId=14', 403);
});

test('Repost vincula a prévia ao original e à sessão, sem aceitar troca de autor, link ou dupla publicação', async t => {
  const { post, login, user } = await setup(t);
  await post(path + '/repost/preview', {}, 401);
  await login();
  const preview = await post(path + '/repost/preview', {});
  assert.equal(preview.url, 'https://altamino.top/p/Test0123');
  assert.ok(preview.credit.includes('Membro fictício'));
  assert.equal(user.calls.filter(c => c.path.endsWith('/blog')).length, 0);
  const body = { confirmation: preview.confirmation, note: 'Para ler', credit: 'Falso', url: 'https://fake.invalid' };
  await post('/posts/12/post-12-1/repost', body, 409);
  await post(path + '/repost', { ...body, note: 'x'.repeat(2001) }, 400);
  const { post: share } = await post(path + '/repost', body);
  assert.equal(share.title, preview.title);
  assert.equal(share.content, 'Para ler\n\n' + preview.credit);
  assert.equal(share.author.uid, user.profile.uid);
  await post(path + '/repost', body, 409);
  await post('/posts/13/post-13-0/repost/preview', {}, 403);
  assert.equal(user.calls.filter(c => c.path.endsWith('/blog')).length, 1);
});

test('Revisão valida os motivos, o autor e o tipo real do post antes de enviar à moderação', async t => {
  const { post, login, user } = await setup(t);
  await post(path + '/review', {}, 401);
  await login();
  for (const reason of [-1, 9, '0', null]) await post(path + '/review', { reason }, 400);
  await post(path + '/review', { reason: 2, message: 'x'.repeat(2001) }, 400);
  await post('/posts/13/post-13-0/review', { reason: 1 }, 403);
  assert.ok(!user.calls.some(c => c.path.endsWith('/flag')));
  await post(path + '/review', { reason: 0, message: ' Teste ', objectId: 'troca', objectType: 0 });
  assert.deepEqual(user.calls.at(-1), { path: '/x12/s/flag', method: 'POST',
    body: { message: 'Teste', objectId: 'post-12-0', objectType: 1, flagType: 0 } });
  user.getPost(12, 'wiki-test').type = 2;
  await post('/posts/12/wiki-test/review', { reason: 200 });
  assert.equal(user.calls.at(-1).body.objectType, 2);
  const own = await post('/posts/12', { title: 'Meu post' });
  await post('/posts/12/' + own.post.id + '/review', { reason: 2 }, 400);
});

test('Curtida usa os valores do AltAmino, confirma enquetes e invalida os dados antigos', async t => {
  const { get, post, login, user } = await setup(t);
  await login();
  await post(path + '/vote', { vote: 4 }, 400);
  await post(path + '/vote', { vote: -1 }, 400);
  for (const vote of [1, 0]) {
    const data = await post(path + '/vote', { vote });
    assert.equal(data.vote, vote);
    const last = user.calls.at(-1);
    if (vote) assert.equal(last.body.value, 4);
    else assert.equal(last.method, 'DELETE');
    assert.equal((await get(path)).post.vote, vote);
  }
  const poll = '/posts/12/post-12-1/poll';
  await post(poll, { optionId: 'bogus' }, 400);
  const { post: voted } = await post(poll, { optionId: 'option-b' });
  assert.deepEqual(voted.poll.options.map(o => o.selected), [false, true]);
  user.getPost(12, 'post-12-1').endTime = '2000-01-01T00:00:00Z';
  await post(poll, { optionId: 'option-a' }, 409);
});

test('Comentários, respostas e publicações com mídia são validados e confirmados', async t => {
  const { get, post, login, user } = await setup(t);
  await login();
  await post(path + '/comments', { content: '   ' }, 400);
  await post(path + '/comments', { content: 'x'.repeat(5001) }, 400);
  assert.equal((await post(path + '/comments', { content: ' Teste ' })).comment.content, 'Teste');
  assert.equal((await get(path + '/comments')).comments.length, 2);
  await post(path + '/comments', { content: 'Resposta', respondTo: 'root-comment' });
  assert.equal((await get(path + '/comments/root-comment')).comments.length, 2);
  await post('/posts/12', { title: ' ' }, 400);
  await post('/posts/12', { title: 'Teste', images: ['https://outra.invalid/teste.png'] }, 400);
  await post('/posts/12', { title: 'Teste', images: Array(9).fill('https://media.altamino.top/1.png') }, 400);
  const { url } = await post('/media', { data: 'iVBORw0KGgo=', contentType: 'image/png' });
  const created = await post('/posts/12', { title: 'Teste com imagem', content: 'Corpo', images: [url] });
  assert.deepEqual(user.calls.at(-1).body.mediaList, [[100, url, null, null]]);
  assert.equal(created.post.images[0].url, url);
  assert.equal((await get('/posts/12/' + created.post.id)).post.title, 'Teste com imagem');
  assert.deepEqual(await post(path + '/link', {}), { url: 'https://altamino.top/p/Test0123' });
  user.linkCode = 'https://outro.invalid';
  await post(path + '/link', {}, 502);
});

test('Um chat público só é acessado com vínculo e a entrada exige confirmação explícita', async t => {
  const { get, post, login, user } = await setup(t);
  await login();
  await get('/spaces/13/chats', 403);
  assert.deepEqual((await get('/spaces/12/chats')).chats.map(c => c.threadId), ['public-room']);
  await post('/spaces/12/chats/general/open', { join: true }, 404);
  const route = '/spaces/12/chats/public-room/open';
  await post(route, { join: false }, 409);
  assert.ok(user.calls.every(c => c.method === 'GET'));
  assert.equal((await post(route, { join: true })).chat.membershipStatus, 1);
  assert.equal((await post(route, { join: false })).chat.threadId, 'public-room');
  assert.equal(user.calls.filter(c => c.path.includes('/member/')).length, 1);
  assert.deepEqual((await get('/chats?all=1')).chats.map(c => c.ndcId), [0, 12]);
  assert.deepEqual((await get('/chats?ndcId=12')).chats.map(c => c.ndcId), [12]);
  await get('/chats?ndcId=12&all=1', 400);
  await post('/chats/public-room/presence', { ndcId: 12 });
  assert.equal(user.calls.some(c => c.path === 'call'), false);
});

test('Mensagens enviadas e recebidas pelo fluxo de eventos conservam a conversa de origem', { timeout: 5000 }, async t => {
  const { login, stream, user, post } = await setup(t);
  await login();
  const ctl = new AbortController();
  t.after(() => ctl.abort());
  const events = await stream(ctl.signal);
  assert.equal(events.status, 200);
  const reader = events.body.getReader();
  const read = async () => new TextDecoder().decode((await reader.read()).value);
  assert.match(await read(), /event: status/);
  const sent = await post('/chats/general/messages', { ndcId: 0, content: 'Teste', replyTo: 'initial' });
  assert.equal(user.calls.at(-1).body.replyMessageId, 'initial');
  const packet = await read();
  assert.match(packet, /event: packet/);
  assert.ok(!packet.includes('not-forwarded'));
  assert.ok(packet.includes(sent.message.messageId));
  user.addMessage('second-room', 12, 'Outra conversa');
  const next = await read();
  assert.match(next, /"ndcId":12/);
  assert.match(next, /"threadId":"second-room"/);
  await reader.cancel();
});

test('Imagens e IDs malformados não passam para o navegador e o ranking remove duplicatas', () => {
  for (const bad of ['data:image/png,foo', 'javascript:void(0)', 'https://outra.invalid', null, 'https://media.altamino.top:8000/a'])
    assert.equal(mediaUrl(bad), undefined);
  const good = 'https://media.altamino.top/p.png';
  assert.equal(mediaUrl(good.replace('https:', 'http:')), good);
  const space = spaceCard({ ndcId: 1, name: 'Arte' });
  const raw = { blogId: 'b', title: ' Post ', mediaList: [[100, good], [100, good], [100, 'file:///b'], [101, good]] };
  const post = postCard(raw, space);
  assert.equal(post.images.length, 1);
  assert.equal(post.title, 'Post');
  assert.equal(postCard({ ...raw, status: 1 }, space), null);
  assert.equal(postCard({ ...raw, ndcId: 5 }, space), null);
  assert.equal(postCard({ ...raw, needHidden: true }, space), null);
  assert.equal(postCard({ ...raw, blogId: '../a' }, space), null);
  assert.equal(commentCard({ commentId: 'a', status: 1 }), null);
  assert.equal(rankPosts([post, post], 'hot').length, 1);
});

test('A paginação das comunidades alterna os grupos e respeita os limites de cada feed', async t => {
  const { guest, get, user, login } = await setup(t);
  const extra = Array.from({ length: 13 }, (_, i) => ({ ...guest.spaces[0], ndcId: 40 + i, name: 'Espaço ' + i }));
  guest.spaces.push(...extra);
  user.spaces.push(...extra);
  const first = await get('/feed');
  assert.equal(first.groups, 3);
  assert.equal(first.sources.length, 5);
  assert.deepEqual(nextBatch([first]), { group: 1, start: 0 });
  const second = await get('/feed?group=1');
  assert.equal(second.sources.length, 6);
  assert.equal(second.posts[0].community.ndcId >= 43, true);
  const third = await get('/feed?group=2');
  assert.equal(third.sources.length, 4);
  assert.deepEqual(nextBatch([first, second, third]), { group: 0, start: 8 });
  const end = await get('/feed?group=0&start=8');
  const otherEnd = await get('/feed?group=1&start=8');
  const finalEnd = await get('/feed?group=2&start=8');
  assert.deepEqual(nextBatch([first, second, third, end]), { group: 1, start: 8 });
  assert.equal(nextBatch([first, second, third, end, otherEnd, finalEnd]), null);
  assert.deepEqual(nextBatch([{ ...first, more: false }]), { group: 1, start: 0 });
  await get('/feed?group=1&ndcId=12', 400);
  const before = guest.calls.length;
  await get('/feed?refresh=1');
  assert.equal(guest.calls.length, before + 5);
  await login();
  for (const c of extra) user.joined.add(c.ndcId);
  const joined = await get('/feed?source=joined&group=2');
  assert.equal(joined.sources.length, 2);
  assert.equal(joined.groups, 3);
});

test('Buscar alguém e abrir um chat existente não convida nem envia mensagem', async t => {
  const { get, post, user, login } = await setup(t);
  const route = '/chats/people?ndcId=0&q=Membro';
  await get(route, 401);
  await login();
  const { people } = await get(route);
  assert.equal(people.length, 2);
  await get('/chats/people?ndcId=13&q=Membro', 403);
  await post('/chats/direct', { ndcId: 0, uid: 'fixture-user', invite: true }, 403);
  await post('/chats/direct', { ndcId: 0, uid: 'unknown', invite: true }, 403);
  const opened = await post('/chats/direct', { ndcId: 0, uid: people[0].uid });
  assert.equal(opened.chat.threadId, 'general');
  assert.equal(user.calls.filter(c => c.method === 'POST').length, 0);
});

test('Um convite privado só ocorre após confirmação e verificação bem-sucedida de conversa anterior', async t => {
  const { get, post, user, login } = await setup(t);
  await login();
  const { people } = await get('/chats/people?ndcId=12&q=Membro');
  const selected = { uid: people[0].uid, ndcId: 12 };
  assert.deepEqual(await post('/chats/direct', selected), { needsInvitation: true });
  assert.equal(user.calls.filter(c => c.method === 'POST').length, 0);
  user.failNext = true;
  await post('/chats/direct', { ...selected, invite: true }, 502);
  assert.equal(user.calls.filter(c => c.method === 'POST').length, 0);
  const result = await post('/chats/direct', { ...selected, invite: true });
  assert.equal(result.ndcId, 12);
  assert.equal(result.chat.title, people[0].nickname);
  assert.equal((await post('/chats/direct', { ...selected, invite: true })).chat.threadId, result.chat.threadId);
  const operations = user.calls.filter(c => c.method === 'POST');
  assert.equal(operations.length, 1);
  assert.deepEqual(operations[0].body, { type: 0, inviteeUids: [selected.uid] });
});

test('A marca de leitura mantém o horário recebido do serviço e não aceita datas inválidas', async t => {
  const { get, post, user, login } = await setup(t);
  await login();
  const { messageId, createdTime } = user.addMessage('general', 0, 'Exemplo');
  await post('/chats/general/read', { ndcId: 0, messageId, createdTime: 'ontem' }, 400);
  const { lastReadTime } = await post('/chats/general/read', { ndcId: 0, messageId, createdTime });
  assert.equal(createdTime, lastReadTime);
  const list = await get('/chats?all=1');
  assert.equal(list.chats[0].lastReadTime, lastReadTime);
  assert.equal(list.chats[0].lastMessageSummary.messageId, messageId);
});
