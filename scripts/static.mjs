import { build } from 'vite';
import { zipSync, strToU8 } from 'fflate';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, mkdir, realpath, lstat, unlink } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

const project = fileURLToPath(new URL('../', import.meta.url));
process.chdir(project);
const command = process.argv[2];
assert(['portable','https','pages','both'].includes(command));
const read = async file => readFile(file, 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const dataUrl = async (file, type) => 'data:' + type + ';base64,' + (await readFile(file)).toString('base64');

async function packageHtml() {
  await build({ mode: 'portable' });
  const dir = 'dist-portable/';
  let html = await read(dir + 'index.html');
  const script = /<script [^>]*src="\.\/(assets\/[\w.-]+\.js)"[^>]*><\/script>/g;
  const style = /<link [^>]*href="\.\/(assets\/[\w.-]+\.css)"[^>]*>/g;
  const jsFiles = [...html.matchAll(script)];
  const cssFiles = [...html.matchAll(style)];
  assert.equal(jsFiles.length, 1);
  assert.equal(cssFiles.length, 1);
  let code = (await read(dir + jsFiles[0][1])).replaceAll(/\r\n?/g, '\n');
  code = code.replace(/<\/script/gi, '<\\/script');
  const hash = createHash('sha256').update(code).digest('base64');
  const font = await dataUrl('public/fonts/Roboto.ttf', 'font/ttf');
  const logo = await dataUrl('public/altamino-oficial-pt.png', 'image/png');
  const css = (await read(dir + cssFiles[0][1])).replace(/(?:\.\.\/|\.\/|\/)fonts\/Roboto\.ttf/g, () => font);
  assert(css.includes('data:font/ttf;base64,'));
  const ofl = (await read('public/fonts/OFL.txt') + '\n' + await read(dir + 'AVISOS.txt')).replaceAll(/-{2,}/g,'- -');
  html = html.replace(script,'').replace(style, () => '<style>' + css + '</style>')
    .replaceAll('./altamino-oficial-pt.png', () => logo)
    .replace("script-src 'self'", "script-src 'sha256-" + hash + "'")
    .replace('</body>', () => '<script>' + code + '</script>\n<!--\n' + ofl + '\n-->\n</body>');
  assert(!/<script [^>]*src=|<link [^>]*href="(?!data:)|\bimport\.meta\b/.test(html));
  assert(html.includes("script-src 'sha256-"));
  await writeFile(dir + 'AltAmino.html', html);
  const files = {
    'AltAmino.html': strToU8(html),
    'LEIA-ME.txt': strToU8('AltAmino Web | Edição portátil\n\nExtraia o ZIP e abra AltAmino.html no navegador. Não é necessário instalar nada. É preciso ter internet para acessar o AltAmino.\n\nA senha é enviada diretamente ao AltAmino. A sessão desta aba termina ao sair, atualizar ou fechar. As mensagens são reais. Para chamadas, use o aplicativo ou consulte a extensão experimental em Chamadas no PC.\n\nEste cliente é independente. Use apenas cópias de procedência conhecida.\n'),
    'LICENSE.txt': await readFile('LICENSE'),
    'AVISOS.txt': await readFile(dir + 'AVISOS.txt'),
  };
  const zip = zipSync(files, { level: 6, mtime: new Date(2000,0,1) });
  await writeFile(dir + 'AltAmino-portatil.zip', zip);
  console.log('Edição portátil pronta, ' + zip.byteLength + ' bytes compactados.');
  return zip;
}

// Sync only this project's generated files. Never remove a hand-edited or
// unrelated file, a directory, or anything accessed through a symlink.
async function syncPages() {
  await mkdir('docs', {recursive:true});
  const target = resolve('docs');
  assert.equal(await realpath(target), target);
  const manifest = 'docs/.generated.json';
  const previous = await read(manifest).then(JSON.parse).catch(e => {
    if (e.code !== 'ENOENT') throw e;
    return {};
  });
  const next = Object.create(null);
  async function safePath(name) {
    assert(/^[\w./-]+$/.test(name) && !name.startsWith('/') && !name.includes('..'));
    const dest = resolve(target, name);
    assert(dest.startsWith(target + sep));
    const folder = dirname(dest);
    assert(folder === target || dirname(folder) === target);
    await mkdir(folder, {recursive: true});
    assert.equal(await realpath(folder), folder);
    const stat = await lstat(dest).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (stat) assert(stat.isFile() && stat.nlink === 1 && !stat.isSymbolicLink());
    return dest;
  }
  const changes = [];
  for (const path of (await readdir('dist-pages',{recursive:true})).sort()) {
    const name = path.split(sep).join('/');
    const from = 'dist-pages/' + name;
    const stat = await lstat(from);
    if (stat.isDirectory()) continue;
    assert(stat.isFile());
    const value = await readFile(from);
    const dest = await safePath(name);
    const old = await readFile(dest).catch(e => { if (e.code !== 'ENOENT') throw e; });
    const checksum = next[name] = digest(value);
    if (old && digest(old) === checksum) continue;
    if (old && digest(old) !== previous[name]) throw new Error('Há uma edição manual em docs/' + name);
    changes.push([dest,value]);
  }
  for (const [dest,value] of changes) await writeFile(dest, value);
  for (const [name,checksum] of Object.entries(previous)) {
    if (Object.hasOwn(next,name) || !/^assets\/[\w.-]+\.(js|css)$/.test(name)) continue;
    const dest = await safePath(name);
    const old = await readFile(dest).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (old && digest(old) === checksum) await unlink(dest);
  }
  await writeFile(await safePath('.generated.json'),JSON.stringify(next,null,2)+'\n');
  console.log('Publicação estática preparada em docs/.');
}

const portable = await packageHtml();
if (command === 'https' || command === 'both') {
  await build({ mode: 'static' });
  // A static build later placed on a github.io host also offers the portable
  // ZIP instead of a password form, so its download must work there too.
  await writeFile('dist-static/AltAmino-portatil.zip', portable);
}
if (command === 'pages' || command === 'both') {
  await build({ mode: 'pages' });
  await writeFile('dist-pages/.nojekyll', '');
  await writeFile('dist-pages/AltAmino-portatil.zip', portable);
  await syncPages();
}
