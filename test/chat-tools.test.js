import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import { setup } from './support/setup.js';
import { PhoneService } from './support/phone-service.js';
import { describeSystemMessage } from '../src/chat-events.js';

const room = '/chats/public-room';
const target = { ndcId: 12, uid: 'fixture-friend' };
const gift = { ...target, coins: 2 };

test('Convidar exige chamada ativa neste chat, intenção e um participante real da conversa', async t => {
  const { get, post, login, user } = await setup(t, PhoneService);
  const action = { ...target, confirm: true };
  await get(room + '/members?ndcId=12', 401);
  await post(room + '/invite', action, 401);
  await login();
  const { people } = await get(room + '/members?ndcId=12');
  assert.deepEqual(people.map(p => p.uid), ['fixture-friend', 'fixture-user', 'fixture-second']);
  assert.equal(people[2].rank, 'Desenhista');
  await get(room + '/members?ndcId=13', 403);
  await post(room + '/invite', action, 409);
  user.activeCall = { ndcId: 0, threadId: 'public-room' };
  await post(room + '/invite', action, 409);
  user.activeCall = { ndcId: 12, threadId: 'public-room' };
  await post(room + '/invite', target, 403);
  for (const uid of ['blocked','invited','fixture-user','wrong','absent']) await post(room + '/invite', { ...action, uid }, 403);
  assert.equal(user.rings, 0);
  await post(room + '/invite', action);
  assert.equal(user.rings, 1);
  assert.equal(user.ringPath, '/x12/s/chat/thread/public-room/member/fixture-friend/invite-av-chat');
});

test('Amino Coins usa confirmação única e vinculada a chat, destinatário, valor e saldo', async t => {
  const { get, post, login, user } = await setup(t, PhoneService);
  const path = room + '/tip';
  await post(path + '/preview', gift, 401);
  await login();
  const options = await get(path + '?ndcId=12');
  assert.equal(options.host.uid, target.uid);
  assert.equal(options.balance, user.coins);
  for (const coins of [0, 1.5, '1', -1, 501]) await post(path + '/preview', { ...gift, coins }, 400);
  await post(path, gift, 409);
  await post(path + '/preview', { ...gift, uid: 'fixture-second' }, 409);
  const a = await post(path + '/preview', gift);
  user.coins -= 3;
  await post(path, { ...gift, confirmation: a.confirmation }, 409);
  const b = await post(path + '/preview', gift);
  const original = user.thread.author;
  user.thread.author = user.profile;
  user.thread.uid = user.profile.uid;
  await post(path, { ...gift, confirmation: b.confirmation }, 409);
  await get(path + '?ndcId=12', 409);
  user.thread.uid = original.uid; user.thread.author = original;
  assert.equal(user.tipped, 0);
  const preview = await post(path + '/preview', gift);
  const body = { ...gift, confirmation: preview.confirmation };
  await post(path, { ...body, coins: 10 }, 409);
  await post('/chats/general/tip', { ...body, ndcId: 0 }, 409);
  await post(path, body, 403, { forge: true });
  assert.equal(user.tipped, 0);
  const [r, s] = await Promise.all([post(path, body, [200,409]), post(path, body, [200,409])]);
  assert.equal([r,s].filter(v => v.sent).length, 1);
  assert.equal(user.tipped, 2);
  await post(path, body, 409);
  const messages = await get(room + '/messages?ndcId=12');
  assert.equal(describeSystemMessage(messages.messages[0]).kind, 'tip');
  assert.equal((await get('/wallet')).balance, preview.balance - 2);
  user.coins = 1;
  await post(path + '/preview', gift, 409);
});

test('Mensagem de voz conversão offline de WebM, Ogg e MP4 para AAC, sem arquivos ou microfone', async t => {
  const { post, login, user } = await setup(t, PhoneService);
  const path = room + '/voice';
  await post(path, { ndcId: 12 }, 401);
  await login();
  for (const data of [undefined,'xxx','a'.repeat(200), 'a'.repeat(2800000)]) await post(path, { ndcId:12, data }, 400);
  assert.equal(user.clip, undefined);
  for (const format of ['webm', 'ogg', 'mp4']) {
    const output = execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=400:duration=0.45',
      '-ac', '1', ...(format === 'mp4' ? ['-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov'] : ['-c:a', 'libopus']), '-f', format, 'pipe:1'],
      { windowsHide: true, timeout: 15000 });
    const global = format === 'mp4';
    const result = await post(global ? '/chats/general/voice' : path, { ndcId: global ? 0 : 12, data: output.toString('base64'), replyTo: 'reply' });
    assert.equal(result.message.threadId, global ? 'general' : 'public-room');
    assert.equal(user.messages.get(result.message.threadId)[0].messageId, result.message.messageId);
    assert.equal(result.message.mediaType, 110);
    assert.equal(user.clip.type, 2);
    assert.equal(user.clip.replyMessageId, 'reply');
    assert.equal(user.clip.header[0], 0xff);
    assert.equal(user.clip.header[1] & 0xf6, 0xf0);
  }
});
