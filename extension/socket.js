import { EventEmitter } from 'events';

// Adapt a private worker channel to the small interface of the Node client.
export function workerSockets(post) {
  let next=0;
  const sockets=new Map();
  class ExtensionSocket extends EventEmitter {
    readyState=0;
    constructor(url,{headers}) {
      super();
      this.id=++next;
      sockets.set(this.id,this);
      post({bridge:'socket',action:'open',id:this.id,url,headers});
    }
    send(text,done) {
      if(this.readyState!==1){done?.(new Error('Conexão encerrada.'));return;}
      post({bridge:'socket',action:'send',id:this.id,text});
      done?.();
    }
    close(){
      if(this.readyState>=2)return;
      this.readyState=2;
      post({bridge:'socket',action:'close',id:this.id});
      this.finish();
    }
    terminate(){this.close();}
    finish(){
      if(this.readyState===3)return;
      sockets.delete(this.id);
      this.readyState=3;
      this.emit('close');
      this.removeAllListeners();
    }
  }
  function accept(data){
    if(data?.bridge!=='socket')return;
    const socket=sockets.get(data.id);
    if(!socket)return;
    if(data.event==='open' && socket.readyState===0){socket.readyState=1;socket.emit('open');}
    if(data.event==='message' && socket.readyState===1 && typeof data.text==='string')socket.emit('message',data.text);
    if(data.event==='error')socket.emit('error',new Error('O AltAmino não confirmou a conexão de chamadas.'));
    if(data.event==='close')socket.finish();
  }
  return {ExtensionSocket,accept};
}
