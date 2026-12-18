// No history, content scripts, external messages or listeners on browsing tabs.
const api=globalThis.browser ?? globalThis.chrome;
api.action.onClicked.addListener(()=>{void api.tabs.create({url:api.runtime.getURL('index.html#chats')});});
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
