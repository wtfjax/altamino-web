import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { unzipSync, strFromU8 } from 'fflate';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const string = path => readFile(path,'utf8');
const sha = (data,format='hex')=> createHash('sha256').update(data).digest(format);
const files = async dir => {
  const result=[];
  for(const path of await readdir(dir,{recursive:true})) {
    if((await stat(dir+'/'+path)).isFile()) result.push(path.split(sep).join('/'));
  }
  return result.sort();
};
const manifest = JSON.parse(await string('docs/.generated.json'));
assert.deepEqual((await files('docs')).filter(f=>f!=='.generated.json'), Object.keys(manifest).sort());
assert.ok(Object.hasOwn(manifest,'.nojekyll'));
assert.ok(Object.hasOwn(manifest,'AltAmino-portatil.zip'));
for(const [name,hash] of Object.entries(manifest)) {
  assert.match(name,/^[\w./-]+$/);
  assert(!name.startsWith('/') && !name.includes('..'));
  assert.equal(sha(await readFile('docs/'+name)),hash,'Arquivo modificado em docs/'+name);
}
function browserOnly(source) {
  assert(!/https?:\/\/(?:127\.0\.0\.1|localhost):43\d\d|\/api\/events|AgoraRTC_N-production|SIMULAÇÃO LOCAL|fixture-user|aa-qa-simulacao/.test(source),'O site contém uma referência de teste ou do servidor opcional.');
}
function verifyPolicy(html) {
  assert(html.includes('name="referrer" content="no-referrer"'));
  assert(html.includes("connect-src https://service.altamino.top https://media.altamino.top;"));
  assert(html.includes("form-action 'none'"));
}
for(const dir of ['docs','dist-static']) {
  const names=await files(dir);
  assert(!names.some(f=> /(^|\/)(?:\.env|api|server|node_modules)(?:\/|$)|\.map$|CallPanel|AgoraRTC|livekit/i.test(f)));
  const html=await string(dir+'/index.html');
  verifyPolicy(html);
  const entries=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  assert(entries.some(f=>f.endsWith('.js')) && entries.some(f=>f.endsWith('.css')));
  for(const url of entries) assert(url.startsWith('./')&&names.includes(url.slice(2)),url);
  for(const name of names.filter(f=>f.endsWith('.css')||f.endsWith('.js'))) {
    const source=await string(dir+'/'+name);
    browserOnly(source);
    if(name.endsWith('.css')) for(const [,url] of source.matchAll(/url\(["']?([^'")]+)["']?\)/g)) {
      if(!/^(?:data:|#)/.test(url)) assert(!url.startsWith('/')&&names.includes(posix.join(dirname(name),url)),url);
    }
  }
  assert(names.includes('fonts/Roboto.ttf')&&names.includes('fonts/OFL.txt'));
  assert(names.some(f=>f.startsWith('assets/direct-')&&f.endsWith('.js')));
}
const zip=await readFile('docs/AltAmino-portatil.zip');
assert.deepEqual(zip,await readFile('dist-portable/AltAmino-portatil.zip'));
const data=unzipSync(zip);
assert(data['AVISOS.txt']&&data['LEIA-ME.txt']&&data['LICENSE.txt']);
const portable=strFromU8(data['AltAmino.html']);
assert(portable===await string('dist-portable/AltAmino.html'));
verifyPolicy(portable);
browserOnly(portable);
const parts=[...portable.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(parts.length,1);
const code=parts[0][1];
new Script(code, {filename:'AltAmino.html'});
assert(portable.includes("script-src 'sha256-"+sha(code,'base64')+"'"));
assert(!/<(?:link|script)\b[^>]*\s(?:href|src)="(?!data:)/i.test(portable));
assert(portable.includes('data:font/ttf;base64,') && portable.includes('data:image/gif;base64,'));
assert((await stat('dist-web/index.html')).isFile());
assert.equal(JSON.parse(await string('vercel.json')).outputDirectory,'dist-static');
console.log('Confere a integridade de '+Object.keys(manifest).length+' arquivos do Pages, do ZIP portátil e das compilações local e HTTPS.');
