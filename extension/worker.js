import { extensionService } from './session.js';

const service=extensionService({
  allowLogin:['chrome-extension:','moz-extension:'].includes(self.location.protocol),
  post:value=>self.postMessage(value),
});
self.onmessage=async ({data})=>{
  if(data?.bridge==='socket') {service.accept(data);return;}
  if(!Number.isSafeInteger(data?.id))return;
  try {self.postMessage({id:data.id,...await service.request(data)});}
  catch {self.postMessage({id:data.id,status:500,data:{error:'Não foi possível processar esta ação.'}});}
};
