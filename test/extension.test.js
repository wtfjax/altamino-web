import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as pause, setImmediate as settle } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { checkHandshake, extensionTab, firefoxHook, installOne, limitedRule, socketOrigins } from '../extension/permissions.js';
import { attachSockets } from '../extension/host.js';
import { extensionService } from '../extension/session.js';
import { manifest } from '../extension/manifest.js';
import { codecLabels, readFormats } from '../src/media-formats.js';

const origin='chrome-extension://'+'c'.repeat(32)+'/';
const page=origin+'index.html#chats';
const fox='moz-extension://aa-example/index.html#chats';
const device='A'.repeat(82);
const endpoint=socketOrigins[0].slice(0,-1)+'?signbody='+device+'%7C1760123456789';
const fields={
  NDCDEVICEID:device, NDCLANG:'pt', AUID:'demo', NDCAUTH:'sid=unit-test-only',
  'NDC-MSG-SIG':'a'.repeat(28), 'X-Kioraa-RTC':'livekit/1','X-AltAmino-Reactions':'1',
};
function listener(){
  const handlers=new Set();
  return {addListener:h=>handlers.add(h),removeListener:h=>handlers.delete(h),
    fire:(...args)=>{for(const h of [...handlers])h(...args);},size:()=>handlers.size};
}
function chromeApi(){
  const rules=new Map(), changes=[],ports=[];
  const api={runtime:{id:'c'.repeat(32),getURL:path=>origin+path,
    getManifest:()=>manifest('Chrome','1.5.0'),onInstalled:listener(),onMessage:listener(),connect:({name})=>{
    assert.equal(name,'aa-handshake');
    const port={onMessage:listener(),onDisconnect:listener(),disconnect(){this.disconnected=true;this.onDisconnect.fire();}};
    ports.push(port);
    queueMicrotask(()=>port.onMessage.fire({tab:8}));
    return port;
  }},tabs:{getCurrent:async()=>({id:8})},declarativeNetRequest:{async updateSessionRules({removeRuleIds=[],addRules=[]}){
    for(const id of removeRuleIds)rules.delete(id);
    for(const rule of addRules)rules.set(rule.id,rule);
    changes.push(rules.size);
  }}};
  return {api,rules,changes,ports};
}

test('Os dois pacotes reconhecem apenas o site publicado, sem histórico, cookies ou código remoto',()=>{
  for(const name of ['Chrome','Firefox']) {
    const m=manifest(name,'1.5.0');
    const site='https://altamino-web.vercel.app/*';
    assert.equal(m.manifest_version,3);
    assert.deepEqual(m.host_permissions,['https://service.altamino.top/*','https://media.altamino.top/*',...socketOrigins,site]);
    assert.deepEqual(m.content_scripts,[{matches:[site],js:['site.js'],run_at:'document_start',all_frames:false}]);
    assert.deepEqual(m.permissions,name==='Chrome'?['declarativeNetRequestWithHostAccess','scripting']:['webRequest','webRequestBlocking','scripting']);
    for (const key of ['externally_connectable','web_accessible_resources','optional_permissions']) assert.equal(m[key],undefined);
    assert.match(m.content_security_policy.extension_pages,/script-src 'self'; worker-src 'self';/);
    assert.doesNotMatch(JSON.stringify(m),/unsafe-eval|<all_urls>|tabs|cookies|storage/);
  }
  assert.throws(()=>manifest('outro','1'));
});

test('Abertura aceita só o endereço exato do serviço e os sete campos esperados',()=>{
  const result=checkHandshake(endpoint,{...fields,'User-Agent':'omitido','Accept-Language':'pt-BR','Authorization':'omitido'});
  assert.deepEqual(new Set(result.map(h=>h.name)),new Set(Object.keys(fields)));
  for(const invalid of [
    endpoint.replace('wss:','ws:'), endpoint.replace('ws1','ws4'),endpoint.replace('top/','top.example/'),
    endpoint.replace('ws1','demo@ws1'),endpoint.replace('top/','top:443/'), endpoint.replace('%7C','|'),
    endpoint+'#abc',endpoint+'&extra=1',endpoint.replace('signbody','other'),endpoint.replace(device,device.slice(1)),
  ]) assert.throws(()=>checkHandshake(invalid,fields));
  for(const patch of [{NDCDEVICEID:'B'.repeat(82)}, {NDCAUTH:'sid=bad\r\nOther:value'}, {AUID:'  '},
    {'NDC-MSG-SIG':'%'},{'X-Kioraa-RTC':'other'}, {NDCLANG:'en'}])
    assert.throws(()=>checkHandshake(endpoint,{...fields,...patch}));
});
test('Uma página comum e outra extensão não podem pedir uma regra para o socket',async()=>{
  const {api,rules}=chromeApi();
  for (const url of ['https://example.invalid/index.html','file:///index.html',origin+'index.html?host=bad',origin+'outro.html']) {
    assert.equal(extensionTab(url),false);
    await assert.rejects(installOne(api,url,endpoint,fields));
  }
  await assert.rejects(installOne(api,page.replace('ccc','aaa'),endpoint,fields));
  for (const id of [-1,null,'8',2147483647])assert.throws(()=>limitedRule(id,page,endpoint,fields));
  assert.equal(rules.size,0);
});
test('Chrome vincula a regra ao iniciador, à aba, à URL inteira e apenas à abertura do socket',async()=>{
  const {api,rules,ports}=chromeApi();
  const release=await installOne(api,page,endpoint,fields);
  const {condition,action}=rules.get(9);
  assert.deepEqual(condition,{urlFilter:'|'+endpoint+'|',isUrlFilterCaseSensitive:true,
    initiatorDomains:[api.runtime.id],requestDomains:['ws1.altamino.top'],resourceTypes:['websocket'],tabIds:[8]});
  assert.equal(action.requestHeaders.length,7);
  assert(action.requestHeaders.every(h=>h.operation==='set'));
  await release();
  assert.equal(rules.size,0);
  assert(ports[0].disconnected);
});
test('O inicializador recusa outras origens e limpa a regra da própria aba se ela fechar no meio da conexão',async()=>{
  const {api,rules}=chromeApi();
  const open=[];
  api.action={onClicked:listener()};
  api.runtime.onConnect=listener();
  api.tabs.create=async({url})=>open.push(url);
  const timers=new Set();
  runInNewContext(await readFile(new URL('../extension/launcher.js',import.meta.url),'utf8'),{chrome:api,
    setTimeout:cb=>{timers.add(cb);return cb;},clearTimeout:cb=>timers.delete(cb)});
  api.action.onClicked.fire();
  assert.deepEqual(open,[page]);
  rules.set(9,{});rules.set(10,{});
  const events=[];
  const port={name:'aa-handshake',sender:{id:api.runtime.id,tab:{id:8},frameId:0,url:page},
    onDisconnect:listener(),disconnect:()=>events.push('bye'),postMessage:({tab})=>events.push(tab)};
  api.runtime.onConnect.fire({...port,sender:{...port.sender,url:'https://example.invalid/index.html'}});
  api.runtime.onConnect.fire({...port,sender:{...port.sender,frameId:1}});
  api.runtime.onConnect.fire(port);
  assert.deepEqual(events,['bye','bye',8]);
  assert.equal(timers.size,1);
  port.onDisconnect.fire();
  assert.equal(timers.size,0);
  assert.deepEqual([...rules.keys()],[10]);
  api.runtime.onConnect.fire(port);
  for(const f of timers)f();
  assert.equal(timers.size,0);
});
test('Firefox só associa os campos uma vez ao documento correto e preserva os cabeçalhos do navegador',async()=>{
  let handler;
  const hook={addListener(h,filter,extra){
    assert.deepEqual(filter,{urls:[socketOrigins[0]],types:['websocket'],tabId:8});
    assert.deepEqual(extra,['blocking','requestHeaders']);handler=h;
  },removeListener(h){assert.equal(h,handler);handler=null;}};
  const api={webRequest:{onBeforeSendHeaders:hook},runtime:{getURL:()=>fox.split('#')[0]},tabs:{getCurrent:async()=>({id:8})}};
  assert.throws(()=>firefoxHook(api,8,page,endpoint,fields));
  const release=await installOne(api,fox,endpoint,fields);
  const details={url:endpoint,method:'GET',tabId:8,type:'websocket',frameId:0,documentUrl:fox,
    requestHeaders:[{name:'Origin',value:'moz-extension://aa-example'},{name:'ndcauth',value:'old'}]};
  for(const patch of [{tabId:2},{frameId:1},{url:endpoint+'x'},{method:'POST'},{type:'other'},{documentUrl:page},
    {documentUrl:'https://example.invalid/index.html',originUrl:fox},{documentUrl:undefined},{documentUrl:fox.replace('example','other')}])
    assert.equal(handler({...details,...patch}),undefined);
  const {requestHeaders}=handler(details);
  assert.equal(requestHeaders.length,8);
  assert.equal(requestHeaders[0].name,'Origin');
  assert(!requestHeaders.some(h=>h.value==='old'));
  assert.equal(handler(details),undefined);
  release();
  assert.equal(handler,null);
});
test('Abertura interrompida, erro, tempo excedido ou saída apagam a regra e a autorização',async()=>{
  for(const reason of ['close','error','timeout','dispose','throw']){
    const {api,rules,ports}=chromeApi(),received=[];
    class WS {constructor(){if(reason==='throw')throw Error('test');queueMicrotask(()=>{if(reason==='error')this.onerror();});} close(){} }
    const bridge=attachSockets({postMessage:msg=>received.push(msg)},{api,href:page,Socket:WS,timeout:reason==='timeout'?10:5000});
    bridge.accept({bridge:'socket',action:'open',id:1,url:endpoint,headers:fields});
    await settle();
    if(reason==='close')bridge.accept({bridge:'socket',action:'close',id:1});
    if(reason==='dispose')bridge.dispose();
    if(reason==='timeout')await pause(26);
    await settle();
    assert.equal(rules.size,0,reason);
    assert.equal(ports[0].disconnected,true);
    assert.equal(received.filter(m=>m.event==='close').length,reason==='dispose'?0:1);
    assert(!JSON.stringify(received).includes('sid='));
    bridge.dispose();
  }
});

async function fixture(t,{provider='livekit',allowLogin=true}={}){
  const {api,rules,changes}=chromeApi(),events=[],commands=[],controls=[],address={threadId:'general',ndcId:0};
  let worker, socket;
  class WS {
    readyState=0;
    bufferedAmount=0;
    constructor(url) {
      socket=this;
      controls.push(rules.size===1 && !url.includes('sid') && rules.get(9)?.condition.urlFilter==='|'+url+'|');
      queueMicrotask(()=>{this.readyState=1;this.onopen();});
    }
    send(value) {
      const {t,o}=JSON.parse(value);
      commands.push(t);
      const response=({100:101,103:104,105:102,112:113,116:117,200:201})[t];
      const extra=t===200?{channelName:'unit',channelUid:10,channelKey:provider==='livekit'?'demo.demo.demo':'006'+'a'.repeat(40)}:
        t===112?{user:{joinRole:o.joinRole}}:t===105?{channelType:1,userList:[]}:{};
      queueMicrotask(()=>this.onmessage({data:JSON.stringify({t:response,o:{id:o.id,...address,...extra}})}));
    }
    close(){this.readyState=3;this.onclose();}
  }
  const host=attachSockets({postMessage:msg=>queueMicrotask(()=>worker.accept(msg))},{api,href:page,Socket:WS});
  worker=extensionService({allowLogin,
    post:msg=>{if(msg.bridge==='socket')queueMicrotask(()=>host.accept(msg));else events.push(msg);},
    fetchImpl:async url=>{
      if(url.endsWith('/auth/login'))return Response.json({sid:'unit-test-only',userProfile:{uid:'demo',nickname:'Teste'}});
      if(url.endsWith('/chat/thread/general'))return Response.json({thread:{...address,membershipStatus:1,extensions:{channelType:1}}});
      if(url.endsWith('/chat/thread/locked'))return Response.json({thread:{...address,threadId:'locked',membershipStatus:0}});
      throw Error('Unexpected endpoint');
    },
  });
  t.after(()=>{worker.dispose();host.dispose();});
  let csrf='';
  const send=(path,body={})=>worker.request({path,method:'POST',csrf,body});
  const login=await send('/auth/login',{email:'demo@example.invalid',password:'simulated'});
  csrf=login.data.csrf;
  return {worker,send,login,controls,events,commands,rules,changes,ws:()=>socket,address};
}
test('Abrir uma conversa vinda do site verifica a conta, a comunidade e a participação sem entrar na chamada',async t=>{
  const {worker,commands,controls,send}=await fixture(t);
  const read=(thread='general',ndcId=0)=>worker.request({path:'/rtc/linked-chat/'+thread+'?ndcId='+ndcId});
  const result=await read();
  assert.equal(result.status,200);
  assert.equal(result.data.chat.threadId,'general');
  assert.equal(result.data.chat.extensions.channelType,1);
  assert.equal((await read('locked')).status,403);
  assert.equal((await read('general',88)).status,403);
  assert.deepEqual(commands,[]);
  assert.deepEqual(controls,[]);
  await send('/auth/logout');
  assert.equal((await read()).status,401);
});
test('Extensão com conta simulada passa por login, conexão, resposta de controle, presença, entrada, saída e logout',async t=>{
  const {worker,send,login,controls,events,commands,rules,changes,ws,address}=await fixture(t);
  assert.equal(login.status,200);
  assert(!JSON.stringify(login).includes('unit-test-only'));
  assert.equal((await worker.request({path:'/rtc/connect',method:'POST'})).status,403);
  assert.equal((await send('/rtc/connect')).status,200);
  assert.equal((await send('/rtc/check')).status,200);
  assert.deepEqual(controls,[true]);
  assert.deepEqual(changes,[1,0]);
  assert.equal(rules.size,0);
  const presence=await send('/chats/general/presence',{ndcId:0});
  assert.equal(presence.data.channelType,1);
  const joined=await send('/rtc/join',{...address,mode:'voice',audience:true,start:false});
  assert.equal(joined.status,200);
  assert.equal(joined.data.provider,'livekit');
  assert.equal(joined.data.url,'wss://rtc.kioraa.xyz');
  assert.equal(joined.data.role,2);
  assert.equal(joined.data.audience,true);
  ws().onmessage({data:JSON.stringify({t:201,o:{channelKey:'demo.demo.demo'}})});
  assert.equal((await send('/rtc/leave')).status,200);
  assert.deepEqual(commands,[116,100,105,100,112,200,103]);
  assert.equal((await send('/auth/logout')).status,200);
  await settle();
  assert.equal(ws().readyState,3);
  assert.equal((await send('/rtc/check')).status,401);
  assert.doesNotMatch(JSON.stringify(events),/demo\.demo|unit-test-only|NDCAUTH|channelKey/);
});
test('Uma origem comum não recebe conta nem socket na compilação de extensão',async t=>{
  const {send,login,controls}=await fixture(t,{allowLogin:false});
  assert.equal(login.status,403);assert.equal((await send('/rtc/connect')).status,401);
  assert.equal(controls.length,0);
});
test('Sala Agora é recusada e abandonada sem fornecer uma conexão de mídia incorreta',async t=>{
  const {send,address,commands}=await fixture(t,{provider:'agora'});
  const reply=await send('/rtc/join',{...address,mode:'voice',start:false,audience:true});
  assert.equal(reply.status,502);
  assert.match(reply.data.error,/aplicativo/);
  assert.equal(commands.at(-1),103);
  assert(!JSON.stringify(reply).includes('006aaaa'));
});
test('O diagnóstico de mídia considera apenas pacotes reais e não exibe identificadores da conexão',async()=>{
  const stats=new Map([
    ['01',{type:'codec',mimeType:'audio/OPUS',clockRate:48000}],
    ['02',{type:'codec',mimeType:'video/VP8',clockRate:90000}],
    ['03',{type:'codec',mimeType:'video/H264'}],
    ['04',{type:'codec',mimeType:'audio/red',clockRate:48000}],
    ['05',{type:'codec',mimeType:'audio/private-id'}],
    ['a',{type:'inbound-rtp',packetsReceived:5,codecId:'01',trackIdentifier:'private-id'}],
    ['b',{type:'inbound-rtp',packetsReceived:1,codecId:'02'}],
    ['c',{type:'inbound-rtp',packetsReceived:0,codecId:'03'}],
    ['d',{type:'outbound-rtp',packetsSent:1,codecId:'04'}],
    ['e',{type:'outbound-rtp',packetsSent:1,codecId:'05'}],
  ]);
  assert.deepEqual(codecLabels(stats,'inbound-rtp'),['Opus · 48 kHz','VP8']);
  assert.deepEqual(codecLabels(stats,'outbound-rtp'),['RED (redundância) · 48 kHz']);
  assert.deepEqual(codecLabels(stats,'codec'),[]);
  const transport={getStats:async()=>stats};
  assert.deepEqual(await readFormats({engine:{pcManager:{subscriber:transport,publisher:transport}}}),{rx:'Opus · 48 kHz / VP8',tx:'RED (redundância) · 48 kHz'});
  assert.equal(await readFormats({engine:{pcManager:{subscriber:{getStats:async()=>{throw Error('closed');}}}}}),null);
});
