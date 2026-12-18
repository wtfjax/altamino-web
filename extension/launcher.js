const api=globalThis.browser ?? globalThis.chrome;
api.action.onClicked.addListener(()=>{void api.tabs.create({url:api.runtime.getURL('index.html#chats')});});
const match=api.runtime.getManifest().content_scripts[0].matches[0];

// An install may finish while the original chat is open. Activate only that
// site's top-level documents, without a reload that would end their session.
api.runtime.onInstalled.addListener(({reason})=>{
  if(reason!=='install' && reason!=='update')return;
  api.tabs.query({url:match}).then(tabs=>{
    for(const tab of tabs) {
      if(!Number.isSafeInteger(tab.id) || tab.id<0 || tab.discarded || !tab.url?.startsWith(match.slice(0,-1))) continue;
      api.scripting.executeScript({target:{tabId:tab.id},files:['site.js']}).catch(()=>{});
    }
  }).catch(()=>{});
});

// No external messaging. Only our content script can request navigation.
// There is no arbitrary URL, login, socket command, or media permission here.
api.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(msg?.action!=='aa-open' || Object.keys(msg).length!==2 ||
     sender.id!==api.runtime.id || sender.frameId!==0 || !Number.isSafeInteger(sender.tab?.id) || sender.tab.id<0 ||
     !sender.url?.startsWith(match.slice(0,-1)) || typeof msg.room!=='string' ||
     (msg.room!=='' && !/^(0|[1-9]\d{0,9})\/[a-zA-Z0-9_-]{1,100}\/(listen|speak)$/.test(msg.room)))return;
  const fragment=msg.room ? '#chats?call='+msg.room : '#chats';
  api.tabs.create({url:api.runtime.getURL('index.html')+fragment}).then(()=>respond(true),()=>respond(false));
  return true;
});

if(api.declarativeNetRequest && api.runtime.getURL('index.html').startsWith('chrome-extension:')) {
  // Only the private app document can open this cleanup channel. The service
  // worker sees a tab id, never a URL to modify, session headers or tokens.
  const guards=new Map();
  api.runtime.onConnect.addListener(port=>{
    const sender=port.sender, id=sender?.tab?.id;
    if(port.name!=='aa-handshake'||sender?.id!==api.runtime.id||sender.frameId!==0||
       sender.url?.split('#')[0]!==api.runtime.getURL('index.html')||
       !Number.isSafeInteger(id)||id<0||id>=2147483647) { port.disconnect();return; }
    guards.set(id,port);
    function forget() {
      clearTimeout(timer);
      if(guards.get(id)!==port)return;
      guards.delete(id);
      api.declarativeNetRequest.updateSessionRules({removeRuleIds:[id+1]}).catch(()=>{});
    }
    const timer=setTimeout(forget,12000);
    port.onDisconnect.addListener(forget);
    try {port.postMessage({tab:id});} catch {forget();}
  });
}
