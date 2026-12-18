// Only the app's private extension tab is eligible. No content scripts, no
// external messages and no read or write access to ordinary browsing tabs.
export const hosts = Object.freeze(['ws1.altamino.top','ws2.altamino.top','ws3.altamino.top']);
export const socketOrigins = hosts.map(host=>'wss://'+host+'/*');
const keys = ['NDCDEVICEID','AUID','NDCAUTH','NDC-MSG-SIG','NDCLANG','X-Kioraa-RTC','X-AltAmino-Reactions'];
const denied = () => new Error('A conexão de chamadas não pertence a esta aba do AltAmino.');
export function extensionTab(href) {
  try {
    const page = new URL(href);
    return ['moz-extension:','chrome-extension:'].includes(page.protocol) && !!page.hostname && !page.search &&
      !(page.username || page.password || page.port) && page.pathname === '/index.html';
  } catch { return false; }
}
export function checkHandshake(url, headers) {
  if (!headers || typeof url!=='string') throw denied();
  const target = new URL(url);
  const body = target.searchParams.get('signbody');
  if (!hosts.includes(target.hostname) || !/^[A-F0-9]{82}\|\d{13}$/.test(body || '') ||
      url !== 'wss://'+target.hostname+'/?signbody='+encodeURIComponent(body) ||
      headers.NDCDEVICEID !== body.split('|')[0] || !/^sid=[!-~]{1,3072}$/.test(headers.NDCAUTH || '') ||
      !/^[a-z0-9_-]{1,128}$/i.test(headers.AUID || '') || !/^[A-Za-z0-9+/]{20,128}={0,2}$/.test(headers['NDC-MSG-SIG'] || '') ||
      headers['X-Kioraa-RTC']!=='livekit/1' || headers.NDCLANG!=='pt' || headers['X-AltAmino-Reactions']!=='1') throw denied();
  return keys.map(name=> {
    const value=headers[name];
    if (typeof value!=='string' || !/^[!-~]+$/.test(value)) throw denied();
    return {name,value};
  });
}
function requireTabId(id) {
  if(!Number.isSafeInteger(id)||id<0||id>=2147483647) throw denied();
}
export function limitedRule(id,origin,url,headers) {
  requireTabId(id);
  if(!extensionTab(origin) || !origin.startsWith('chrome-extension:')) throw denied();
  const host=new URL(origin).hostname;
  if(!/^[a-p]{32}$/.test(host)) throw denied();
  const changes=checkHandshake(url,headers);
  return {
    id:id+1, priority:1,
    condition:{
      urlFilter:'|'+url+'|', isUrlFilterCaseSensitive:true,
      initiatorDomains:[host], requestDomains:[new URL(url).hostname],
      resourceTypes:['websocket'],tabIds:[id]
    },
    action:{type:'modifyHeaders',requestHeaders:changes.map(({name,value})=>({header:name,operation:'set',value}))}
  };
}

// The Firefox hook only exists during a single handshake in the current
// extension document. Do not trust the URL alone or change ambient headers.
export function firefoxHook(api,id,origin,url,headers) {
  requireTabId(id);
  if(!extensionTab(origin) || !origin.startsWith('moz-extension:')) throw denied();
  const fields=checkHandshake(url,headers);
  const hook=api.webRequest.onBeforeSendHeaders;
  const remove=()=>hook.removeListener(handler);
  const samePage=value=>{
    if(!extensionTab(value))return false;
    const incoming=new URL(value);
    return incoming.protocol==='moz-extension:' && incoming.host===new URL(origin).host;
  };
  let used=false;
  function handler(details){
    if(used || details.url!==url || details.tabId!==id || details.type!=='websocket' ||
       details.frameId!==0 || details.method!=='GET' ||
       !samePage(details.documentUrl || details.originUrl)) return;
    used=true;
    const preserve=(details.requestHeaders || []).filter(h=>!keys.some(k=>h.name.toLowerCase()===k.toLowerCase()));
    return {requestHeaders:preserve.concat(fields)};
  }
  hook.addListener(handler,{urls:['wss://'+new URL(url).hostname+'/*'],types:['websocket'],tabId:id},['blocking','requestHeaders']);
  return remove;
}

export async function installOne(api,href,url,headers) {
  if (!extensionTab(href) || !extensionTab(api?.runtime?.getURL?.('index.html'))) throw denied();
  const page=new URL(href);
  if (api.runtime.getURL('index.html') !== page.protocol+'//'+page.host+'/index.html') throw denied();
  const current = await api.tabs.getCurrent();
  requireTabId(current?.id);
  const id=current.id;
  if(page.protocol==='moz-extension:') return firefoxHook(api,id,href,url,headers);
  const rule=limitedRule(id,href,url,headers);
  const dnr=api.declarativeNetRequest;
  const guardian=await guardTab(api,id);
  try {await dnr.updateSessionRules({removeRuleIds:[rule.id],addRules:[rule]});}
  catch (error) {guardian.disconnect();throw error;}
  // Capture just the rule id, never the rule body.
  return cleanupRule(dnr,rule.id,guardian);
}
function guardTab(api,id) {
  return new Promise((resolve,reject)=>{
    const port=api.runtime.connect({name:'aa-handshake'});
    const timer=setTimeout(fail,3000);
    function done(){
      clearTimeout(timer);
      port.onDisconnect.removeListener(fail);
      port.onMessage.removeListener(ready);
    }
    function fail(){done();reject(denied());port.disconnect();}
    function ready(msg){if(msg?.tab!==id)return fail();done();resolve(port);}
    port.onMessage.addListener(ready);
    port.onDisconnect.addListener(fail);
  });
}
function cleanupRule(dnr,id,port) {
  return async()=>{
    try {await dnr.updateSessionRules({removeRuleIds:[id]});}
    finally {port.disconnect();}
  };
}
