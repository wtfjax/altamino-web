// Double-click launcher for Windows. Always use the local, production build.
// The ordinary server command keeps its own environment and does not open a tab.
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { localPort } from './local-port.js';

const probeOnly = process.argv.includes('--probe');

async function startLocal() {
  const { port, running } = await localPort();
  const origin = 'http://127.0.0.1:' + port;
  if (!running) {
    if (probeOnly) { process.exitCode = 1; return; }
    process.env.HOST = '127.0.0.1';
    process.env.PORT = String(port);
    process.env.NODE_ENV = 'production';
    delete process.env.PUBLIC_ORIGIN;
    delete process.env.RENDER_EXTERNAL_URL;
    delete process.env.COOKIE_SECURE;
    const { server } = await import('./index.js');
    if (!server.listening) await once(server, 'listening');
    const check = await localPort();
    if (check.port !== port || !check.running) throw new Error('O servidor local não respondeu.');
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
