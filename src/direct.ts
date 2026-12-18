import WorkerClient from '../direct/worker.js?worker&inline';

type Result = { id: number; status: number; data: any };
type Waiting = { resolve: (r: Result) => void; reject: (e: Error) => void };
const requests = new Map<number, Waiting>();
let worker: Worker | undefined;
let nextId = 0;

export function disconnect() {
  worker?.terminate();
  worker = undefined;
  for (const request of requests.values()) request.reject(new Error('Conexão encerrada. Atualize a página para entrar de novo.'));
  requests.clear();
}
function createWorker() {
  const instance = new WorkerClient();
  instance.onmessage = ({ data }: MessageEvent<Result>) => {
    if (instance !== worker) return;
    const waiting = requests.get(data.id);
    if (!waiting) return;
    waiting.resolve(data);
  };
  instance.onerror = instance.onmessageerror = () => {
    if (instance !== worker) return;
    disconnect();
    window.dispatchEvent(new Event('aa-session-ended'));
  };
  return instance;
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', disconnect);
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}

// Stop displaying obsolete results as soon as the caller loses interest.
// A timed-out write is never retried automatically.
export function invoke(path: string, method: string, body: unknown, csrf: string, signal?: AbortSignal) {
  return new Promise<Result>((resolve, reject) => {
    signal?.throwIfAborted();
    const id = ++nextId;
    worker ??= createWorker();
    const cleanup = () => {
      requests.delete(id);
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => { cleanup(); reject(new DOMException('Operação cancelada.', 'AbortError')); };
    const timer = window.setTimeout(() => {
      cleanup();
      if (path === '/auth/login') disconnect();
      reject(new Error(method === 'GET' ? 'O AltAmino demorou para responder.' :
        'Sem confirmação. Confira se a ação foi concluída antes de repetir.'));
    }, 90000);
    signal?.addEventListener('abort', abort, { once: true });
    requests.set(id, {
      resolve: result => { cleanup(); resolve(result); },
      reject: error => { cleanup(); reject(error); },
    });
    try { worker.postMessage({ id, path, method, body, csrf }); }
    catch { cleanup(); reject(new Error('Não foi possível iniciar esta solicitação.')); }
  });
}
