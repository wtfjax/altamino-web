import { RealtimeClient } from '../server/realtime.js';
import { registerRtc } from '../server/rtc-routes.js';
import { ServiceError } from '../server/http-client.js';
import { safePacket } from '../server/chat-model.js';
import { BrowserClient } from '../direct/client.js';
import { createService } from '../direct/service.js';
import { workerSockets } from './socket.js';

export class ExtensionClient extends RealtimeClient {
  connection=new AbortController();
  requestSignal(){return BrowserClient.prototype.requestSignal.call(this);}
  readCredentials(value) {
    const result=super.readCredentials(value);
    if(result.provider!=='livekit') throw new ServiceError('Esta sala usa outra tecnologia de chamada. Abra a sala pelo aplicativo.',409);
    return result;
  }
  watchThread(address) {
    if(this.socket?.readyState!==1 || this.closed)
      return BrowserClient.prototype.watchThread.call(this,address);
    return super.watchThread(address);
  }
  close(){
    this.connection.abort();
    super.close();
  }
}
export function extensionService({post,allowLogin,fetchImpl,guestFactory}) {
  const {ExtensionSocket,accept}=workerSockets(post);
  function clientFactory() {
    const client=new ExtensionClient({WebSocketImpl:ExtensionSocket,fetchImpl});
    const emit=(event,value)=>{if(!client.closed)post({bridge:'event',event,value});};
    client.on('packet',packet=>emit('packet',safePacket(packet)));
    client.on('status',value=>emit('status',{connected:Boolean(value.connected),callInterrupted:Boolean(value.callInterrupted)}));
    return client;
  }
  function addRoutes(app,session) {
    registerRtc(app,session);
    app.post('/api/rtc/check',session,async (req,res)=>{
      await req.session.client.rpc('ping');
      res.json({ok:true});
    });
    app.post('/api/rtc/connect',session,async (req,res)=>{
      const client=req.session.client;
      await client.connect();
      post({bridge:'event',event:'status',value:{connected:client.socket?.readyState===1}});
      res.json({connected:true});
    });
  }
  const service=createService({clientFactory,guestFactory,allowLogin,addRoutes,
    onExpire:()=>post({bridge:'expired'})});
  return {...service,accept};
}
