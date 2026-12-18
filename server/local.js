// Double-click launcher for Windows. Always use the local, production build.
// The ordinary server command keeps its own environment and does not open a tab.
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const origin = 'http://127.0.0.1:4318';
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const probeOnly = process.argv.includes('--probe');

async function running() {
  try {
    const response = await fetch(origin + '/api/status', {
      signal: AbortSignal.timeout(2500), redirect: 'error',
    });
    const data = response.ok && (await response.json());
    if (data?.name === 'AltAmino Web' && data.source?.package === 'com.altamino.amino.master') {
      if (data.version === version) return true;
      throw new Error('Outra versão do AltAmino Web já está em execução na porta 4318. Feche o servidor antigo antes de iniciar esta versão.');
    }
  } catch (err) {
    if (err?.cause?.code === 'ECONNREFUSED') return false;
    if (err.message?.startsWith('Outra versão')) throw err;
  }
  throw new Error('A porta 4318 está ocupada ou sem resposta. Não foi possível confirmar o AltAmino Web.');
}

async function startLocal() {
  if (!(await running())) {
    if (probeOnly) { process.exitCode = 1; return; }
    process.env.HOST = '127.0.0.1';
    process.env.PORT = '4318';
    process.env.NODE_ENV = 'production';
    delete process.env.PUBLIC_ORIGIN;
    delete process.env.RENDER_EXTERNAL_URL;
    delete process.env.COOKIE_SECURE;
    const { server } = await import('./index.js');
    if (!server.listening) await once(server, 'listening');
    if (!(await running())) throw new Error('O servidor local não respondeu.');
  } else if (probeOnly) return;

  console.log('AltAmino Web disponível em ' + origin + '/');
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    const launcher = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe');
    const child = spawn(launcher, ['url.dll,FileProtocolHandler', origin + '/'], {
      detached: true, stdio: 'ignore', windowsHide: true,
    });
    child.on('error', () => console.log('Abra o endereço acima no navegador.'));
    child.unref();
  }
}

startLocal().catch(error => {
  console.error(error?.message || 'Não foi possível iniciar o site.');
  process.exitCode = 2;
});
