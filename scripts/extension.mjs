import { build } from 'vite';
import { strToU8, zipSync } from 'fflate';
import { fileURLToPath } from 'node:url';
import { readFile, readdir, writeFile, mkdir, lstat } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { sep } from 'node:path';
import { manifest } from '../extension/manifest.js';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const version=JSON.parse(await readFile('package.json','utf8')).version;
const dir='dist-extension/';
const read=async f=>(await readFile(f,'utf8')).replace(/\r\n?/g,'\n');
async function notices(){
  const licenses=[await read(dir+'AVISOS.txt'),'Extensão | LiveKit e dependências'];
  for (const pkg of ['livekit-client','@livekit/mutex','@livekit/protocol','events','jose','loglevel','machina','sdp-transform','tslib','typed-emitter','webrtc-adapter','sdp']) {
    const path='node_modules/'+pkg+'/';
    const file=(await readdir(path)).find(x=>/^LICENSE(?:[-.].+)?$/i.test(x));
    assert(file,pkg);
    licenses.push(pkg+'\n'+await read(path+file));
  }
  licenses.push('@bufbuild/protobuf\nCopyright 2021-2024 Buf Technologies, Inc.\nApache License 2.0 (texto acima). Protobuf · BSD-3-Clause\n'+await read('extension/LICENSE-protobuf.txt'));
  return licenses.join('\n\n');
}
await build({mode:'extension'});
const files={};
for(const source of (await readdir(dir,{recursive:true})).sort()) {
  const file=source.split(sep).join('/');
  const stat=await lstat(dir+file);
  if(stat.isDirectory()) continue;
  assert(stat.isFile() && /^[\w./-]+$/.test(file) && !file.includes('..') && !file.endsWith('.map'));
  files[file]=await readFile(dir+file);
}
files['AVISOS.txt']=strToU8(await notices());
files['launcher.js']=strToU8(await read('extension/launcher.js'));
files['site.js']=strToU8(await read('extension/site.js'));
files['icone128.png']=await readFile('extension/icone128.png');
files['PRIVACIDADE.txt']=strToU8(await read('PRIVACY.md'));
files['LEIA-ME.txt']=strToU8(await read('extension/LEIA-ME.txt'));
const out='dist-addons/';
await mkdir(out,{recursive:true});
for(const name of ['Chrome','Firefox']){
  const json=manifest(name,version);
  const packed=zipSync({'manifest.json':strToU8(JSON.stringify(json,null,2)+'\n'),...files},{level:6,mtime:new Date(2000,0,1)});
  await writeFile(out+'AltAmino-'+name+'.zip',packed);
  console.log(name+' · extensão de teste gerada em '+out+'AltAmino-'+name+'.zip');
}
