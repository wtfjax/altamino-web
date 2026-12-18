import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createService, voiceUpload } from '../direct/service.js';
import { BrowserClient } from '../direct/client.js';
import { allowsAccount } from '../direct/policy.js';
import { createRouter } from '../direct/router.js';
import { ServiceError } from '../server/http-client.js';
import { signMessage } from '../server/protocol.js';
import { PhoneService } from './support/phone-service.js';

// No account or network. Test the same message entry point as the tab worker.
const credentials = () => ({ email: 'demo@example.invalid', password: 'only-a-fixture' });
const login = () => ({ path: '/auth/login', method: 'POST', body: credentials() });
const item = '/posts/12/post-12-0';
function setup(t, options = {}) {
  const guest = new PhoneService(), member = new PhoneService();
  const service = createService({ allowLogin:true, clientFactory:()=>member, guestFactory:()=>guest, ...options });
  t.after(() => service.dispose());
  let csrf;
  async function call(path, body, status = 200) {
    const result = await service.request({ path, csrf, body, method:body === undefined ? 'GET' : 'POST' });
    assert.equal(result.status, status, path + ' (' + result.status + ')');
    if (result.data?.csrf) csrf = result.data.csrf;
    return result.data;
  }
  return { service, guest, member, call, signin: () => call('/auth/login',credentials()) };
}

test('Pages não inicia sessão nem em domínio próprio, HTTP externo e arquivos publicados também não', () => {
  for (const origin of ['https://amino.github.io','https://GITHUB.IO.','http://example.com','null','file://','about:blank']) {
    assert.equal(allowsAccount('static', origin), false);
  }
  assert.equal(allowsAccount('pages','https://www.example.invalid'),false);
  assert.equal(allowsAccount('pages','http://127.0.0.1:4318'),false);
  assert.equal(allowsAccount('portable','https://example.org'),false);
  assert.equal(allowsAccount('portable','null'),true);
  assert.equal(allowsAccount('portable','file://'),true);
  assert.equal(allowsAccount('static','https://example.org'),true);
  assert.equal(allowsAccount('static','http://127.0.0.1:4333'),true);
  assert.equal(allowsAccount('unknown','https://example.org'),false);
});

test('A edição pública abre o feed, as comunidades e a loja sem pedir credenciais', async t => {
  let attempts = 0;
  const { call } = setup(t, { allowLogin:false, clientFactory:()=>{attempts++; throw Error('forbidden');} });
  assert.deepEqual(await call('/viewer'),{profile:null});
  assert.ok((await call('/discover?language=pt')).communities.length);
  assert.ok((await call('/feed?source=trending&language=pt')).posts.length);
  assert.equal((await call('/spaces/12')).community.ndcId,12);
  await call('/spaces/12/sections/featured-default');
  assert.equal((await call(item)).post.id,'post-12-0');
  assert.ok((await call(item+'/comments')).comments.length);
  assert.ok((await call('/shop/12/frames')).items.length);
  await call('/auth/login',credentials(),403);
  await call('/chats',undefined,401);
  await call('/wallet',undefined,401);
  await call(item+'/vote',{vote:1},401);
  assert.equal(attempts,0);
});

test('A conta pertence a uma única aba e o retorno do login não repassa senha, e-mail ou SID', async t => {
  const {service, member, call} = setup(t), other = setup(t);
  const cmd = login();
  const result = await service.request(cmd);
  assert.equal(cmd.body.password,'');
  assert.equal(result.status,200);
  assert.ok(result.data.csrf);
  assert.equal(result.data.profile.uid,member.profile.uid);
  assert.doesNotMatch(JSON.stringify(result),/only-a-fixture|not-forwarded|demo@|"sid"/i);
  assert.deepEqual(await other.call('/viewer'),{profile:null});
  await other.call('/communities',undefined,401);
  await call('/auth/logout',{},403);
  await call('/session');
  await call('/auth/logout',{});
  assert.ok(member.closed);
  assert.deepEqual(await call('/viewer'),{profile:null});
  await call('/session',undefined,401);
});

test('A aba recusa autenticações simultâneas e limpa a senha após erro',async t=>{
  let release;
  const loginWait = new Promise(resolve=>{release=resolve;});
  const client = new PhoneService();
  client.login = async () => {await loginWait; throw new ServiceError('Senha recusada',401);};
  const {service}=setup(t,{clientFactory:()=>client});
  const first=login(), second=login();
  const waiting=service.request(first);
  assert.equal((await service.request(second)).status,409);
  assert.equal(second.body.password,'');
  release();
  assert.equal((await waiting).status,401);
  assert.equal(first.body.password,'');
  assert.ok(client.closed);
});

test('A sessão desaparece em oito horas e as operações privadas voltam a exigir autenticação', async t=>{
  let clock = 20000;
  const {call,signin,member}=setup(t,{now:()=>clock});
  await signin();
  clock += 8*60*60*1000;
  assert.deepEqual(await call('/viewer'),{profile:null});
  assert.ok(member.closed);
  await call('/wallet',undefined,401);
});

test('Falha de autenticação durante o chat encerra a sessão, inclusive se a aba continuar aberta',async t=>{
  const {call,signin,member}=setup(t);
  await signin();
  member.request=async()=>{throw new ServiceError('Sessão expirada',401,105);};
  const error=await call('/chats?all=1',undefined,401);
  assert.equal(error.code,105);
  assert.ok(member.closed);
  assert.deepEqual(await call('/viewer'),{profile:null});
});

test('A navegação autenticada mantém o acesso à conta, à carteira e às interações de post',async t=>{
  const {call,signin,member}=setup(t);
  await signin();
  assert.ok((await call('/communities')).communities.some(c=>c.ndcId===12));
  assert.ok((await call('/wallet')).balance>0);
  assert.ok((await call('/wallet/history')).movements.length>0);
  assert.equal((await call(item+'/vote',{vote:1})).vote,1);
  assert.equal((await call(item+'/vote',{vote:0})).vote,0);
  await call(item+'/comments',{content:'Teste isolado'});
  assert.equal(member.coins,970.25);
  assert.ok(member.calls.some(c=>c.method==='DELETE' && c.path.endsWith('/vote')));
});

test('Chat direto consulta histórico, entrega na simulação e lê a resposta na consulta seguinte',async t=>{
  const {call,signin,member}=setup(t); await signin();
  const thread=(await call('/chats?all=1')).chats.find(c=>c.threadId==='general');
  assert.ok(thread);
  const path='/chats/general';
  const room=await call(path+'/presence',{ndcId:0});
  assert.equal(room.thread.threadId,'general');
  assert.deepEqual(room.participants,[]);
  assert.ok((await call(path+'/messages?ndcId=0')).messages.length);
  const {message}=await call(path+'/messages',{content:'Somente no teste',ndcId:0});
  assert.ok(message.messageId);
  member.addMessage('general',0,'Resposta do simulador',{uid:'demo',nickname:'Simulação'});
  const list=(await call(path+'/messages?ndcId=0')).messages;
  assert.ok(list.some(m=>m.messageId===message.messageId));
  assert.ok(list.some(m=>m.content==='Resposta do simulador'));
  assert.equal(member.calls.filter(c=>c.method==='POST' && c.path.endsWith('/message')).length,1);
  await call('/rtc/join',{ndcId:0,threadId:'general'},404);
  await call('/events',undefined,404);
});

test('Uma resposta privada que termina depois de sair não reaparece na aba', async t=>{
  const {call,signin,member}=setup(t);await signin();
  let start,resume;
  const started=new Promise(r=>{start=r;});
  member.request=async()=>{start();return new Promise(r=>{resume=r;});};
  const history=call('/chats/general/messages',undefined,401);
  await started;
  await call('/auth/logout',{});
  resume({messageList:[{messageId:'ignored',content:'obsolete'}]});
  assert.doesNotMatch(JSON.stringify(await history),/obsolete|ignored/);
});

test('O roteador interno rejeita endereços e métodos fora da lista antes de consultar o serviço',async t=>{
  const {service,guest}=setup(t);
  for(const path of ['https://elsewhere.invalid','//host/path','/spaces/../viewer','/spaces/%2e%2e',
    '/spaces/12%2Fposts','/discover?kind=a&kind=b','/spaces/bad%zz','/discover#other','/api/feed','/rtc/token','/events']) {
    assert.ok((await service.request({path})).status>=400,path);
  }
  assert.equal((await service.request({path:'/viewer',method:'PUT'})).status,404);
  assert.equal(guest.calls.length,0);
});

test('Os binários do tema são blobs de imagem, sem HTML ou acesso direto a arquivos locais',async()=>{
  const {app,dispatch}=createRouter();
  app.get('/api/shop/:kind', (req,res)=>res.type('image/'+req.params.kind).set('nosniff','1').send(new Uint8Array([1,2,3])));
  const blob=await dispatch({path:'/shop/png'});
  assert.equal(blob.type,'image/png');
  assert.equal(blob.size,3);
  await assert.rejects(dispatch({path:'/shop/svg'}));
  await assert.rejects(dispatch({path:'/shop/html'}));
});

test('O navegador usa a API HTTPS fixa com assinatura, sem cookies, cabeçalho de agente ou redirecionamentos',async()=>{
  const requests=[];
  const client=new BrowserClient(async(url,options)=>{
    requests.push({url,options});
    return Response.json(url.endsWith('/auth/login') ? {sid:'fixture-id',userProfile:{uid:'sample',nickname:'Teste'}} :
      {thread:{threadId:'forum',membershipStatus:1,extensions:{channelType:1}}});
  });
  await client.login('demo@example.invalid','only-a-fixture');
  const presence=await client.watchThread({ndcId:138,threadId:'forum'});
  assert.equal(presence.channelType,1);assert.deepEqual(presence.participants,[]);
  const [loginRequest,history]=requests;
  assert.equal(loginRequest.url,'https://service.altamino.top/api/v1/g/s/auth/login');
  assert.equal(history.url,'https://service.altamino.top/api/v1/x138/s/chat/thread/forum');
  assert.equal(loginRequest.options.headers['NDC-MSG-SIG'],signMessage(loginRequest.options.body));
  assert.ok(!Object.hasOwn(loginRequest.options.headers,'NDCAUTH'));
  assert.ok(!Object.hasOwn(history.options.headers,'User-Agent'));
  assert.equal(history.options.headers.NDCAUTH,'sid=fixture-id');
  assert.equal(history.options.headers.AUID,'sample');
  assert.equal(history.options.referrerPolicy,'no-referrer');
  assert.equal(history.options.cache,'no-store');
  assert.equal(history.options.credentials,'omit');
  assert.equal(history.options.redirect,'error');
  await assert.rejects(client.request('https://example.invalid/'));
  assert.equal(requests.length,2);
  client.close();assert.equal(client.sid,null);assert.equal(client.profile,null);
  await assert.rejects(client.request('/g/s/chat/thread'));
  assert.equal(requests.length,2);
});

test('A presença não indica participantes inventados nem concede acesso por URL',async()=>{
  const client=new BrowserClient(async()=>Response.json({thread:{threadId:'private',membershipStatus:0}}));
  await assert.rejects(client.watchThread({ndcId:138,threadId:'private'}),e=>e.status===403);
  await assert.rejects(client.watchThread({ndcId:138,threadId:'../evil'}));
  client.close();
});

test('O envio de voz exige quadros AAC completos, com taxa, canais e duração válidos',async()=>{
  const frame=Buffer.from([0xff,0xf1,0x58,0x40,0x01,0x1f,0xfc,0]);
  const good=frame.toString('base64');
  assert.equal(await voiceUpload(good),good);
  for(const data of ['', 'wrong', 'AAAA', 'PGh0bWw+', frame.subarray(0,7).toString('base64'),Buffer.concat(Array(1500).fill(frame)).toString('base64')]){
    await assert.rejects(voiceUpload(data));
  }
});
