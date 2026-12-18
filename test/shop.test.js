import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sections, storeEntry, walletBalance, movement } from '../server/shop-model.js';
import { setup } from './support/setup.js';
import { CommunityService } from './support/community-service.js';

const fixture = t => setup(t, CommunityService);
const frames = '/shop/12/frames', bubbles = '/shop/12/bubbles';
const quoteFor = (post, kind = frames, id = 'frame-b') => post(kind + '/quote', { id, start: 0 });
const consent = q => ({ confirm: true, confirmId: q.confirmId, total: q.total, id: q.item.id });
const writes = user => user.sequence.filter(c => c.method === 'POST');

test('Loja pública usa a comunidade certa e a carteira, a coleção e o perfil exigem sessão', async t => {
  const { get, post, guest } = await fixture(t);
  const local = await get(frames);
  assert.equal(local.items.length, 3);
  assert.equal(local.items[0].price, 500);
  assert.equal(local.items[0].plusPrice, 10);
  assert.equal(local.items[0].duration, 86400);
  assert.equal((await get('/shop/0/bubbles')).items.length, 3);
  assert.ok(guest.sequence.some(c => c.path.startsWith('/x12/s/store/items?sectionGroupId=avatar-frame')));
  assert.ok(guest.sequence.some(c => c.path.startsWith('/g/s/store/items?sectionGroupId=chat-bubble')));
  await get('/shop/14/frames', 403);
  await get('/shop/12/other', 400);
  await get('/shop/12/constructor', 400);
  await get('/shop/-1/bubbles', 400);
  await get(frames + '?start=-12', 400);
  await get(frames + '/art/absent?url=https%3A%2F%2Flocal.invalid%2Fno.zip', 404);
  for (const path of ['/wallet', '/wallet/history', '/spaces/12/me', frames + '/mine', bubbles + '/mine']) await get(path, 401);
  for (const route of ['/quote', '/purchase', '/apply']) await post(frames + route, {}, 401);
  assert.equal(writes(guest).length, 0);
});

test('Carteira da conta compartilha saldo fracionário e extrato paginado sem expor campos privados', async t => {
  const { login, user, get } = await fixture(t);
  await login();
  assert.deepEqual(await get('/wallet'), { balance: 970.25 });
  const history = await get('/wallet/history');
  assert.deepEqual(history.movements.map(m => m.amount), [-29.75, 1000]);
  assert.equal(history.more, false);
  assert.equal((await get('/wallet/history?start=1')).movements[0].amount, 1000);
  assert.ok(user.sequence.some(c => c.path === '/g/s/wallet'));
  assert.ok(user.sequence.every(c => !c.path.startsWith('/x12/s/wallet')));
  assert.equal((await get('/spaces/12/me')).person.rank, 'Desenhista');
  assert.equal((await get('/spaces/12/me')).person.next, 25);
  await get('/spaces/13/me', 403);
  await get('/shop/13/bubbles/mine', 403);
  await get('/wallet/history?start=0001', 400);
  assert.throws(() => walletBalance({ wallet: {} }));
  assert.equal(walletBalance({ wallet: { totalCoins: 9 } }), 9);
  assert.equal(movement({ changedCoins: '3' }), null);
  assert.equal(movement({ originCoinsFloat: -1.25, changedCoins: -1 }).amount, -1.25);
});

test('Oferta sem validade ou de outro espaço não aparece como compra ou item disponível', () => {
  const refObject = { frameId: 'f', name: 'Moldura', status: 0, availableNdcIds: [12],
    restrictionInfo: { restrictType: 4, restrictValue: 150, discountStatus: 1, discountValue: 200 } };
  const raw = { refObjectType: 122, refObjectId: 'f', refObject };
  const entry = () => storeEntry(raw, sections.frames, 12);
  assert.equal(entry().plusPrice, undefined);
  assert.equal(storeEntry(raw, sections.frames, 13), null);
  assert.equal(storeEntry(raw, sections.bubbles, 12), null);
  refObject.resourceUrl = 'https://local.invalid/store-resources/a.zip';
  assert.equal(entry().resourceUrl, undefined);
  refObject.resourceUrl = 'https://media.altamino.top/store-resources/a.zip';
  assert.equal(entry().preview, '/api/shop/12/frames/art/f?start=0');
  refObject.restrictionInfo.restrictValue = -100;
  assert.equal(entry().price, null);
  refObject.restrictionInfo = { restrictType: 0 };
  assert.equal(entry().price, null);
  refObject.restrictionInfo = { restrictType: 1 };
  refObject.ownershipInfo = { ownershipStatus: 1, expiredTime: '2020-01-01T00:00:00Z' };
  assert.equal(entry().owned, false);
  assert.equal(entry().price, null);
  assert.equal(storeEntry(refObject, sections.frames, 12, 0, true), null);
  refObject.ownershipInfo.expiredTime = null;
  refObject.status = 1;
  assert.equal(entry(), null);
  assert.equal(storeEntry(refObject, sections.frames, 12, 0, true).owned, true);
});

test('Compra exige consentimento único, sessão, total, item, comunidade e proteção de origem', async t => {
  const { get, post, login, user } = await fixture(t);
  await login();
  await post(frames + '/quote', { id: 'frame-b' }, 403, { forge: true });
  await post(frames + '/quote', { id: 'frame-b', start: -1 }, 400);
  await post(frames + '/quote', { id: 'frame-a' }, 409);
  await post('/shop/13/frames/quote', { id: 'frame-b' }, 403);
  await post(frames + '/purchase', { id: 'frame-b', confirm: true }, 409);
  const q = await quoteFor(post);
  const yes = consent(q);
  assert.deepEqual([q.total, q.balance], [500, 970.25]);
  for (const body of [{ confirm: false }, { id: 'frame-a' }, { total: 0 }, { confirmId: 'invented' }]) {
    await post(frames + '/purchase', { ...yes, ...body }, 409);
  }
  await post('/shop/0/frames/purchase', yes, 409);
  await post(bubbles + '/purchase', yes, 409);
  await post(frames + '/purchase', yes, 403, { forge: true });
  assert.equal(writes(user).length, 0);
  const saved = await post(frames + '/purchase', yes);
  assert.equal(saved.item.owned, true);
  await post(frames + '/purchase', yes, 409);
  assert.deepEqual(writes(user), [{ path: '/x12/s/store/purchase', method: 'POST', body: { objectId: 'frame-b', objectType: 122 } }]);
  assert.equal((await get('/wallet')).balance, 470.25);
  assert.equal((await get(frames + '/mine')).items.length, 2);
  assert.equal((await get(frames)).items.find(i => i.id === 'frame-b').owned, true);
});

test('Preço e saldo são verificados outra vez, inclusive para Amino+, itens grátis e saldo insuficiente', async t => {
  const { login, post, user } = await fixture(t);
  await login();
  let q = await quoteFor(post);
  user.basePrice++;
  await post(frames + '/purchase', consent(q), 409);
  q = await quoteFor(post);
  user.coins--;
  await post(frames + '/purchase', consent(q), 409);
  q = await quoteFor(post, bubbles, 'bubble-c');
  await post(bubbles + '/purchase', consent(q), 409);
  q = await quoteFor(post);
  user.plus = 1;
  await post(frames + '/purchase', consent(q), 409);
  assert.equal(writes(user).length, 0);
  q = await quoteFor(post);
  assert.equal(q.total, 10);
  await post(frames + '/purchase', consent(q));
  assert.equal(user.coins, 959.25);
  q = await quoteFor(post, frames, 'frame-c');
  assert.equal(q.total, 0);
  await post(frames + '/purchase', consent(q));
  assert.equal(user.coins, 959.25);
  assert.equal(writes(user).length, 2);
});

test('Pedidos concorrentes e resposta de compra incerta nunca causam nova cobrança automática', async t => {
  const { login, post, user, get } = await fixture(t);
  await login();
  const q = await quoteFor(post);
  const actual = user.request.bind(user);
  user.request = async (...args) => {
    const data = await actual(...args);
    return args[0].endsWith('/store/purchase') ? {} : data;
  };
  const results = await Promise.all([0, 1].map(() => post(frames + '/purchase', consent(q), [502, 409])));
  assert.ok(results.some(r => r.error.includes('extrato')));
  assert.ok(results.some(r => r.error.includes('Confirmação')));
  assert.equal(writes(user).length, 1);
  assert.ok((await get(frames + '/mine')).items.find(i => i.id === q.item.id));
});

test('Moldura verificada só muda no perfil selecionado e permite remover', async t => {
  const { login, get, post, user } = await fixture(t);
  await login();
  const change = { confirm: true, target: 'profile', id: 'frame-a' };
  await post('/shop/0/frames/apply', change, 403);
  await post('/shop/13/frames/apply', change, 403);
  await post(frames + '/apply', { ...change, confirm: false }, 400);
  await post(frames + '/apply', { ...change, id: 'frame-b' }, 409);
  assert.equal(writes(user).length, 0);
  assert.deepEqual(await post(frames + '/apply', change), { applied: true });
  assert.ok((await get(frames + '/mine')).items[0].active);
  assert.deepEqual(writes(user)[0], { path: '/x12/s/avatar-frame/apply', method: 'POST', body: { frameId: 'frame-a', applyToAll: 0 } });
  await post(frames + '/apply', { ...change, id: null });
  assert.equal(writes(user)[1].body.frameId, null);
  user.ignore = true;
  await post(frames + '/apply', change, 502);
  const request = user.request.bind(user);
  user.request = async (...args) => {
    const data = await request(...args);
    if (data.userProfile) delete data.userProfile.avatarFrame;
    return data;
  };
  await post(frames + '/apply', { ...change, id: null }, 502);
});

test('Balões de uma conversa e de todas da comunidade usam destinos diferentes e exigem acesso', async t => {
  const { get, login, post, user } = await fixture(t);
  await login();
  const change = { id: 'bubble-a', target: 'chat', threadId: 'public-room', confirm: true };
  const all = { id: 'bubble-b', target: 'community', confirm: true };
  await get(bubbles + '/mine?threadId=public-room', 403);
  await get(frames + '/mine?threadId=public-room', 400);
  await post(bubbles + '/apply', change, 403);
  await post(bubbles + '/apply', { ...change, threadId: 'general' }, 403);
  await post('/shop/0/bubbles/apply', all, 403);
  await post(bubbles + '/apply', { ...all, threadId: 'general' }, 400);
  await post(bubbles + '/apply', { ...all, id: 'bubble-c' }, 409);
  assert.equal(writes(user).length, 0);
  user.thread.membershipStatus = 1;
  await post(bubbles + '/apply', all);
  await post(bubbles + '/apply', change);
  assert.equal((await get(bubbles + '/mine?threadId=public-room')).active, 'bubble-a');
  assert.equal((await get(bubbles + '/mine')).active, 'bubble-b');
  await post(bubbles + '/apply', { ...change, id: null });
  assert.equal((await get(bubbles + '/mine?threadId=public-room')).active, null);
  assert.deepEqual(writes(user).map(c => c.body), [
    { bubbleId: 'bubble-b', applyToAll: 1 }, { bubbleId: 'bubble-a', threadId: 'public-room', applyToAll: 0 },
    { bubbleId: null, threadId: 'public-room', applyToAll: 0 },
  ]);
  user.ignore = true;
  await post(bubbles + '/apply', change, 502);
});
