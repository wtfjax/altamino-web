import test from 'node:test';
import assert from 'node:assert/strict';
import { person } from '../server/forum-model.js';
import { setup } from './support/setup.js';
import { ForumService } from './support/forum-service.js';

const basic = '/profiles/12/fixture-friend';
const cover = 'https://media.altamino.top/cover.gif';
const bg = 'https://media.altamino.top/background.jpg';

test('O perfil reduz a arte pública, preserva títulos locais e descarta endereço externo, dispositivo e dados de contato', () => {
  const user = { uid: 'member', nickname: 'Visitante', ndcId: 12, level: 5, role: 0, email: 'not-forwarded', visitorsCount: 0,
    mediaList: [[100, cover], [100, 'https://externo.invalid/no'], [100, cover], [110, bg]],
    extensions: { customTitles: [{ title: 'Exemplo', color: '#f542bc', id: 'not-forwarded' }], deviceInfo: { private: 1 },
      style: { backgroundMediaList: [[100, bg]], backgroundColor: 'url(https://externo.invalid)' } } };
  const result = person(user, { ndcId: 12, name: 'Arte' });
  assert.equal(result.spaceName, 'Arte');
  assert.equal(result.uid, 'member');
  assert.deepEqual(result.appearance, { covers: [{ url: cover, key: '' }], background: bg, titles: [{ title: 'Exemplo', color: '#f542bc' }] });
  assert.ok(!JSON.stringify(result).includes('not-forwarded'));
  for (const override of [{ hidden: true }, { isBlocked: true }, { ndcId: 13 }, { uid: 'invalid/' }, { status: 1 }]) {
    const p = person({ ...user, ...override }, { ndcId: 12 });
    assert.ok(!p.appearance && !p.uid);
  }
});

test('A prévia pública e os posts do autor não registram visita. A visita requer sessão e impede troca de comunidade', async t => {
  const { get, post, login, user, guest } = await setup(t);
  const { post: article } = await get('/posts/12/post-12-0');
  assert.equal(article.author.uid, 'fixture-friend');
  assert.deepEqual((await get(basic + '/posts')).posts.map(p => p.id), ['post-12-0']);
  await get('/profiles/14/fixture-friend/posts', 403);
  await get('/profiles/0/fixture-friend/posts', 400);
  assert.ok(!guest.calls.some(c => c.path.includes('/user-profile/')));
  await post(basic + '/visit', {}, 401);
  await login();
  await post(basic + '/visit', {}, 403, { forge: true });
  const { person: local, canChat } = await post(basic + '/visit', {});
  assert.equal(local.ndcId, 12);
  assert.equal(local.appearance.visits, 9);
  assert.equal(local.appearance.following, 6);
  assert.equal(local.appearance.followers, 27);
  assert.equal(canChat, true);
  await post(basic + '/visit', {});
  assert.equal(user.calls.filter(c => c.path.includes('/user-profile/')).length, 1);
  const result = await post('/profiles/0/fixture-friend/visit', {});
  assert.equal(result.person.level, undefined);
  assert.equal(result.person.ndcId, 0);
  assert.equal((await post('/profiles/13/fixture-friend/visit', {})).canChat, false);
  await post('/profiles/14/fixture-friend/visit', {}, 403);
  await post('/chats/direct', { ndcId: 13, uid: 'fixture-friend' }, 403);
  const before = user.calls.length;
  await post('/chats/direct', { ndcId: 12, uid: 'fixture-friend' });
  assert.ok(user.calls.slice(before).every(c => c.method === 'GET'));
});

test('Não publica cartões trocados ou bloqueados e não libera convites', async t => {
  class Broken extends ForumService {
    async request(path, options) {
      if (path.includes('/user-profile/')) return { userProfile: { nickname: 'Membro', uid: 'fixture-friend', ndcId: 12, isBlocking: true } };
      return super.request(path, options);
    }
  }
  const { post, login } = await setup(t, Broken);
  await login();
  await post(basic + '/visit', {}, 404);
  await post('/chats/direct', { ndcId: 12, uid: 'fixture-friend', invite: true }, 403);
});
