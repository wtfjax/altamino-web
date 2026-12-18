import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';

const requireModule = createRequire(import.meta.url);
function notices() {
  const packages = ['react','react-dom','scheduler','lucide-react','fflate','@noble/hashes','buffer','base64-js','ieee754'];
  const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n?/g,'\n');
  return [read('LICENSE'),read('THIRD_PARTY_NOTICES.md'),...packages.map(name =>
    name + '\n\n' + read('node_modules/' + name + '/LICENSE'))].join('\n\n');
}
function portableAssets() {
  // Directory order differs between NTFS and Linux. Keep the same ASCII order
  // as the published ZIP so the inline script, CSP hash and archive are stable.
  const files = readdirSync('public/apk')
    .filter(name => /\.(png|gif)$/.test(name))
    .sort((a, b) => {
      const left = a.toUpperCase(), right = b.toUpperCase();
      if (left !== right) return left < right ? -1 : 1;
      return a === b ? 0 : a < b ? -1 : 1;
    })
    .map(name => '/apk/' + name);
  files.push('/altamino-oficial-pt.png');
  return Object.fromEntries(files.map(path => [path,
    'data:image/' + (path.endsWith('.gif') ? 'gif' : 'png') + ';base64,' + readFileSync('public' + path).toString('base64')]));
}
export default defineConfig(({ mode, command }) => {
  const desktop = mode === 'desktop';
  const portable = mode === 'portable';
  const pages = mode === 'pages';
  const extension = mode === 'extension';
  const csp = "default-src 'none'; script-src 'self'; worker-src blob: 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; media-src https: blob:; connect-src https://service.altamino.top https://media.altamino.top; base-uri 'none'; object-src 'none'; form-action 'none'";
  return {
    base: desktop ? '/' : './',
    resolve: { alias: [
      { find: /^buffer$/, replacement: requireModule.resolve('buffer/') },
      { find: /^events$/, replacement: requireModule.resolve('events/') },
      { find: /^aa:worker$/, replacement: resolve(extension ? 'extension/worker.js' : 'direct/worker.js').replaceAll('\\','/') + (extension ? '?worker' : '?worker&inline') }
    ] },
    define: { __PORTABLE_ASSETS__: portable ? JSON.stringify(portableAssets()) : 'undefined' },
    plugins: [react(), {
      name: 'static-policy',
      generateBundle() {
        if (!desktop) this.emitFile({ type:'asset', fileName:'AVISOS.txt', source:notices() });
        if (pages || (!extension && !desktop && !portable)) {
          for (const browser of ['Chrome','Firefox']) {
            const fileName = 'AltAmino-' + browser + '.zip';
            this.emitFile({ type:'asset', fileName, source:readFileSync('dist-addons/' + fileName) });
          }
        }
      },
      transformIndexHtml(html: string) {
        if (desktop || command !== 'build') return html;
        if (extension) return html.replace('<title>AltAmino · Comunidades</title>', '<title>AltAmino · Extensão de chamadas</title>');
        return html.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="' + csp + '">');
      },
    }],
    server: {
      host: '127.0.0.1', port: 5174, strictPort: true,
      ...(desktop ? { proxy: { '/api': 'http://127.0.0.1:4318' } } : {}),
    },
    build: {
      outDir: extension ? 'dist-extension' : desktop ? 'dist-web' : portable ? 'dist-portable' : pages ? 'dist-pages' : 'dist-static',
      // Keep chunks served to already open tabs of the optional desktop server.
      emptyOutDir: !desktop, copyPublicDir: !portable, chunkSizeWarningLimit: portable ? 3500 : 650,
      ...(portable ? {
        modulePreload: false as const, cssCodeSplit: false,
        rollupOptions: { output: { inlineDynamicImports: true, format: 'iife' as const } },
      } : {}),
    },
  };
});
