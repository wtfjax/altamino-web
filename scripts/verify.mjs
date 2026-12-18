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
const pkg=JSON.parse(await string('package.json'));
for(const target of ['Chrome','Firefox']) {
  const name='AltAmino-'+target+'.zip';
  const zip=await readFile('dist-addons/'+name);
  for(const dir of ['docs','dist-static'])assert.equal(sha(await readFile(dir+'/'+name)),sha(zip));
  const files=unzipSync(zip);
  const entries=Object.keys(files);
  for(const f of ['manifest.json','launcher.js','site.js','index.html','AVISOS.txt','PRIVACIDADE.txt','LEIA-ME.txt','icone128.png'])
    assert(files[f] && files[f].length>80,f);
  assert(entries.every(f=>/^[\w./-]+$/.test(f)&&!f.includes('..')&&!f.startsWith('/')&&!/\.map$|AgoraRTC|(^|\/)(node_modules|api|server|\.env)(\/|$)/i.test(f)));
  const manifest=JSON.parse(strFromU8(files['manifest.json']));
  assert.equal(manifest.version,pkg.version);
  assert.equal(manifest.manifest_version,3);
  const site='https://altamino-web.vercel.app/*';
  assert.deepEqual(manifest.content_scripts,[{matches:[site],js:['site.js'],run_at:'document_start',all_frames:false}]);
  assert.equal(strFromU8(files['site.js']),(await string('extension/site.js')).replace(/\r\n?/g,'\n'));
  assert.equal(manifest.externally_connectable,undefined);
  assert.equal(manifest.web_accessible_resources,undefined);
  assert.deepEqual(manifest.host_permissions,[
    'https://service.altamino.top/*','https://media.altamino.top/*',
    'wss://ws1.altamino.top/*','wss://ws2.altamino.top/*','wss://ws3.altamino.top/*',site
  ]);
  assert.deepEqual(manifest.permissions,target==='Chrome'?['declarativeNetRequestWithHostAccess','scripting']:['webRequest','webRequestBlocking','scripting']);
  const policy=manifest.content_security_policy.extension_pages;
  assert(policy.includes("script-src 'self'; worker-src 'self';")&&policy.includes("frame-ancestors 'none'")&&!policy.includes("unsafe-eval"));
  const icon=Buffer.from(files[manifest.icons[128]]);
  assert.equal(icon.readUInt32BE(16),128);
  assert.equal(icon.readUInt32BE(20),128);
  const html=strFromU8(files['index.html']);
  assert(html.includes('Extensão de chamadas'));
  assert(entries.some(f=>/^assets\/worker-[\w-]+\.js$/.test(f)));
  assert(entries.some(f=>/^assets\/CallPanel-[\w-]+\.js$/.test(f)));
  for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g))assert(url.startsWith('./')&&files[url.slice(2)],url);
  for (const f of entries.filter(s=>s.endsWith('.js'))) {
    const code=strFromU8(files[f]);
    browserOnly(code);
    assert(!/\beval\s*\(|\bnew Function\s*\(|onMessageExternal|onConnectExternal/.test(code),f);
  }
}
const zip=await readFile('docs/AltAmino-portatil.zip');
assert.deepEqual(zip,await readFile('dist-portable/AltAmino-portatil.zip'));
assert.equal(sha(zip),sha(await readFile('dist-static/AltAmino-portatil.zip')));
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
// Every packaged icon must appear exactly once and in portable build order.
const icons = [...code.matchAll(/["']\/apk\/([\w.-]+\.(?:png|gif))["']:["']data:image\/(?:png|gif);base64,/g)].map(m=>m[1]);
const expectedIcons = (await readdir('public/apk')).filter(name=>/\.(png|gif)$/.test(name));
assert.deepEqual(icons.slice().sort(),expectedIcons.sort());
const order = icons.map(name=>name.toUpperCase());
assert.deepEqual(order,order.slice().sort(),'Ordem instável dos ícones da edição portátil');
assert(portable.includes("script-src 'sha256-"+sha(code,'base64')+"'"));
assert(!/<(?:link|script)\b[^>]*\s(?:href|src)="(?!data:)/i.test(portable));
assert(portable.includes('data:font/ttf;base64,') && portable.includes('data:image/gif;base64,'));
assert((await stat('dist-web/index.html')).isFile());
assert.equal(JSON.parse(await string('vercel.json')).outputDirectory,'dist-static');
console.log('Integridade verificada em '+Object.keys(manifest).length+' arquivos do Pages, no ZIP portátil, nas duas extensões e nas compilações local e HTTPS.');
