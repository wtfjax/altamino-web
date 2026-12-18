import { installOne } from './permissions.js';

// Only a dedicated worker created by this page can reach this function.
// Never accept window.postMessage, content scripts or external senders.
export function attachSockets(worker, {
  api=globalThis.browser ?? globalThis.chrome, href=globalThis.location?.href,
  Socket=globalThis.WebSocket, install=installOne, timeout=8000
}={}) {
  let disposed=false, current, queue=Promise.resolve();
  const enqueue=task=>queue=queue.then(task,task);
  function report(id,event,text) {
    if(!disposed) worker.postMessage({bridge:'socket',id,event,...(text===undefined?{}:{text})});
  }
  function revoke(state) {
    clearTimeout(state.timer);
    const release=state.release;
    state.release=null;
    if(release) enqueue(async()=>{
      try { await release(); }
      catch {
        // One bounded retry, with independent rule removal on tab close.
        try { await release(); } catch { if(current===state) end(state,true); }
      }
    });
  }
  function end(state,failed=false) {
    if(!state||state.done)return;
    state.done=true;
    if(current===state)current=undefined;
    revoke(state);
    try {state.socket?.close();} catch {}
    if(failed)report(state.id,'error');
    report(state.id,'close');
  }
  function open(id,url,headers) {
    end(current);
    const state=current={id,done:false};
    state.timer=setTimeout(()=>end(state,true),timeout);
    enqueue(async()=>{
      try {
        if (state.done||disposed) return;
        const release=await install(api,href,url,headers);
        state.release=release;
        if(state.done||disposed) {revoke(state);return;}
        const socket=state.socket=new Socket(url);
        socket.binaryType='arraybuffer';
        socket.onopen=()=>{
          if(state.done)return;
          revoke(state);
          report(id,'open');
        };
        socket.onerror=()=>end(state,true);
        socket.onclose=()=>end(state);
        socket.onmessage=({data})=>{
          if(state.done)return;
          if(typeof data!=='string' && !(data instanceof ArrayBuffer) ||
             (data.byteLength??data.length)>2*1024*1024) return end(state,true);
          try { report(id,'message',typeof data==='string'?data:new TextDecoder('utf-8',{fatal:true}).decode(data)); }
          catch {end(state,true);}
        };
      } catch {end(state,true);}
      finally { headers=null; }
    });
  }
  return {
    accept(msg) {
      if(disposed||msg?.bridge!=='socket'||!Number.isSafeInteger(msg.id)||msg.id<1)return;
      if(msg.action==='open') {open(msg.id,msg.url,msg.headers);return;}
      if(!current || msg.id!==current.id)return;
      if(msg.action==='close')return end(current);
      if(msg.action==='send') {
        if(current.socket?.readyState!==1||typeof msg.text!=='string'||msg.text.length>2*1024*1024||
            current.socket.bufferedAmount>2*1024*1024) return end(current,true);
        try {current.socket.send(msg.text);} catch {end(current,true);}
      }
    },
    dispose(){disposed=true;end(current);},
  };
}
