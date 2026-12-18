import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate as tick, setTimeout as pause } from 'node:timers/promises';
import { createContext, runInContext } from 'node:vm';
import { manifest } from '../extension/manifest.js';
import { callLink, observeCallExtension, readCallLink } from '../src/call-link.js';

const website = 'https://altamino-web.vercel.app';
const content = await readFile(new URL('../extension/site.js',import.meta.url),'utf8');
const launcher = await readFile(new URL('../extension/launcher.js',import.meta.url),'utf8');
const sender = { id:'fixture', frameId:0, tab:{id:15},url:website+'/#chats' };
const wrong = ['https://altamino-web.vercel.app.example.org', 'https://altamino-web.vercel.app@evil.invalid',
  'https://altamino-web.vercel.app:8080','http://altamino-web.vercel.app','https://other.vercel.app','https://wtfjax.github.io'];
const invalid = ['-1/a/listen','9/no#extra/speak','4/a/talk','1/a/listen?foo','3/a/listen/b','0/../listen',
  '00/a/speak','1/a+b/speak','1/a/speak\n','2/%2F/listen','1/'+ 'x'.repeat(101)+'/listen',
  '1/a/speak&url=https://example.org','99999999999/a/listen','https://example.org',null,true,{},[]];

function harness(firefox = false) {
  const calls = [], opens = [], injections = [], queries = [];
  const hook = () => ({ addListener(fn) { this.listener = fn; } });
  const origin = firefox ? 'moz-extension://ff/' : 'chrome-extension://chrome/';
  const api = {
    runtime: { id:'fixture', getURL: p=>origin+p, getManifest:()=>manifest(firefox?'Firefox':'Chrome','1.5.0'),
      onMessage:hook(),onInstalled:hook(),sendMessage:async msg=>{
        calls.push(msg);
        return new Promise(resolve=>api.runtime.onMessage.listener(msg,sender,resolve));
      }},
    tabs:{create:async ({url})=>opens.push(url),query:async ({url})=>{
      queries.push(url);
      return [sender.tab,{id:18,url:website+'/'},{id:22,url:website+'/#chats',discarded:true},
        ...wrong.map((url,index)=>({id:50+index,url:url+'/'}))];
    }},
    scripting:{executeScript:async data=>injections.push(data)},
    action:{onClicked:hook()},
  };
  const env = firefox ? { browser:api } : { chrome:api };
  runInContext(launcher,createContext(env));
  const doc = new EventTarget();
  doc.defaultView = new EventTarget();
  const add = doc.addEventListener.bind(doc);
  const clicks = [];
  doc.addEventListener = (name,fn,...rest) => { if (name==='click') clicks.push(fn); else add(name,fn,...rest); };
  const win = { }; win.top = win;
  const page = createContext({ ...env, document:doc, Event, window:win, location:{origin:website} });
  const load = () => runInContext(content,page);
  const click = (room,patch={})=>Promise.all(clicks.map(handle=>handle({
    isTrusted:true,button:0,target:{closest:()=>({isConnected:true,getAttribute:()=>room})},...patch,
  })));
  return {load,doc,page,api,calls,opens,injections,queries,click,origin};
}

test('O destino só admite um chat, uma comunidade válida e a preferência de participação',()=>{
  for(const ndcId of [0,138]) for(const intent of ['listen','speak']) {
    const threadId='room-56_7';
    const path = callLink(ndcId,threadId,intent);
    assert.equal(path,ndcId+'/'+threadId+'/'+intent);
    assert.deepEqual(readCallLink('#chats?call='+path),{ndcId,threadId,intent});
  }
  for(const path of invalid) assert.equal(readCallLink('#chats?call='+path),null);
  assert.equal(callLink(7,'not/valid','speak'),'');
  assert.equal(callLink('1','a','speak'),'');
  assert.equal(readCallLink('#chats'),null);
});
for(const firefox of [false,true]) {
  const browser = firefox ? 'Firefox' : 'Chrome';
  test(browser+' reconhece a instalação antes do aviso, sem gravar um marcador permanente',async()=>{
    const {doc,load,api,calls}=harness(firefox);
    load();
    const states=[];
    const dispose=observeCallExtension(doc,s=>states.push(s),6);
    await pause(14);
    assert.deepEqual(states,['ready']);
    assert.deepEqual(calls,[]);
    api.runtime.id=undefined;
    doc.defaultView.dispatchEvent(new Event('focus'));
    await pause(14);
    assert.deepEqual(states,['ready','missing']);
    dispose();
    doc.dispatchEvent(new Event('aa:calls-ready'));
    assert.equal(states.length,2);
  });
  test(browser+' detecta uma instalação com a aba já aberta e aceita um único clique real',async()=>{
    const {api,load,doc,click,opens,calls,origin,queries,injections}=harness(firefox);
    const states=[];
    const dispose=observeCallExtension(doc,s=>states.push(s),5);
    await pause(14);
    assert.deepEqual(states,['missing']);
    api.runtime.onInstalled.listener({reason:'install'});
    await tick();
    assert.deepEqual(queries,[website+'/*']);
    assert.equal(injections.length,1);
    assert.equal(injections[0].target.tabId,18);
    assert.equal(injections[0].files.join(','),'site.js');
    load(); load();
    assert.equal(states.at(-1),'ready');
    const room=callLink(138,'general','listen');
    await click(room,{isTrusted:false});
    await click(room,{button:2});
    await click(room,{target:{closest:()=>null}});
    assert.deepEqual(opens,[]);
    await click(room);
    assert.deepEqual(opens,[origin+'index.html#chats?call='+room]);
    assert.equal(JSON.stringify(calls),JSON.stringify([{action:'aa-open',room}]));
    await click('');
    assert.equal(opens[1],origin+'index.html#chats');
    dispose();
  });
}
test('A página de outra origem e os subquadros não detectam nem abrem a extensão',async()=>{
  for(const origin of [...wrong,website]) {
    const {load,doc,page,click,opens}=harness();
    if (origin===website) page.window.top={}; else page.location.origin=origin;
    let received=false;
    doc.addEventListener('aa:calls-ready',()=>{received=true;});
    load();
    doc.dispatchEvent(new Event('aa:calls-check'));
    await click('');
    assert.equal(received,false);
    assert.deepEqual(opens,[]);
  }
});
test('O inicializador rejeita destinos externos, comandos adicionais, outros remetentes e abas inválidas',async()=>{
  const {api,opens}=harness();
  const open=(msg,source=sender)=>api.runtime.onMessage.listener(msg,source,()=>{});
  const msg={action:'aa-open',room:'12/a/speak'};
  for(const url of wrong) open(msg,{...sender,url:url+'/'});
  for(const patch of [{id:'bad'},{frameId:1},{tab:null},{tab:{id:-1}}]) open(msg,{...sender,...patch});
  for(const room of invalid) open({...msg,room});
  open({...msg,url:'https://else.invalid'});
  open({...msg,action:'open-tab'});
  assert.deepEqual(opens,[]);
  open(msg);
  assert.equal(opens.length,1);
});
test('Sair do chat cancela a detecção em andamento e ignora respostas atrasadas',async()=>{
  const {doc,load}=harness();
  const states=[];
  const stop=observeCallExtension(doc,s=>states.push(s),4);
  stop(); load();
  await pause(9);
  assert.deepEqual(states,[]);
});
