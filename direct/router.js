import { ServiceError } from '../server/http-client.js';

// Route a request in memory. Only explicitly registered commands are reachable.
// No HTTP listener, arbitrary upstream path, Express dependency or localhost URL.
const badRequest = () => new ServiceError('Endereço inválido.', 400);
function decode(part) {
  try {
    const value = decodeURIComponent(part);
    if (!value || /[\\/?#%\0-\x1f\x7f]/.test(value) || value === '.' || value === '..') throw badRequest();
    return value;
  } catch { throw badRequest(); }
}

function parsePath(path) {
  if (typeof path !== 'string' || path.length > 8192 || !/^\/[a-z]/.test(path) || /[#\x00-\x1f\x7f]/.test(path)) throw badRequest();
  const mark = path.indexOf('?');
  const route = mark === -1 ? path : path.slice(0, mark);
  const parts = route.slice(1).split('/').map(decode);
  const query = Object.create(null);
  if (mark !== -1) {
    for (const [key, value] of new URLSearchParams(path.slice(mark + 1))) {
      if (Object.hasOwn(query, key) || !/^[a-zA-Z][\w-]{0,63}$/.test(key)) throw badRequest();
      query[key] = value;
    }
  }
  return { parts, query };
}

export function createRouter() {
  const routes = [];
  const register = method => (path, ...handlers) => {
    if (!path.startsWith('/api/') || !handlers.length || !handlers.every(fn => typeof fn === 'function')) throw Error('Invalid handler');
    routes.push({ method, segments: path.slice(5).split('/'), handlers });
  };
  const app = { get: register('GET'), post: register('POST') };
  async function dispatch({ path, method = 'GET', body, csrf = '' }) {
    const { parts, query } = parsePath(path);
    const route = routes.find(r => r.method === method && r.segments.length === parts.length &&
      r.segments.every((name, i) => name.startsWith(':') || name === parts[i]));
    if (!route) throw new ServiceError('Função indisponível nesta edição.', 404);
    if (body !== undefined && (method !== 'POST' || !body || typeof body !== 'object' || Array.isArray(body))) throw badRequest();
    const params = Object.create(null);
    route.segments.forEach((name, i) => { if (name.startsWith(':')) params[name.slice(1)] = parts[i]; });
    const req = { params, query, method, body, csrf };
    let status = 200, mime, finished = false, data;
    const res = {
      json(value) { data = value; finished = true; },
      type(value) { mime = value; return this; },
      set() { return this; },
      status(value) { status = value; return this; },
      end() { finished = true; },
      send(bytes) {
        if (!/^image\/(png|jpeg|webp|gif)$/.test(mime) || !(bytes instanceof Uint8Array)) throw badRequest();
        data = new Blob([bytes], { type: mime });
        finished = true;
      },
    };
    for (const handler of route.handlers) {
      let proceed = false;
      await handler(req, res, () => { proceed = true; });
      if (finished || !proceed) break;
    }
    if (!finished) throw new ServiceError('A operação foi interrompida.', 409);
    if (status >= 400) throw new ServiceError(data?.error || 'Conteúdo indisponível.', status);
    return data;
  }
  return { app, dispatch };
}

// Per-tab pacing is a courtesy to the service, not an authorization boundary.
export function rateLimit({ windowMs, limit, message }) {
  let start = 0, count = 0;
  return (_req, _res, next) => {
    const now = Date.now();
    if (now - start >= windowMs) { start = now; count = 0; }
    if (++count > limit) throw new ServiceError(message?.error || 'Aguarde um pouco para tentar novamente.', 429);
    next();
  };
}
