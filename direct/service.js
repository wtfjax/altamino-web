import { BrowserClient } from './client.js';
import { createRouter, rateLimit } from './router.js';
import { registerForum } from '../server/forum.js';
import { registerChats } from '../server/chat-routes.js';
import { ownProfile } from '../server/chat-model.js';
import { CosmeticPackages } from '../server/cosmetics.js';
import { ServiceError } from '../server/http-client.js';

const life = 8 * 60 * 60 * 1000;
const sessionError = () => new ServiceError('Entre na sua conta para continuar.', 401);
const csrf = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');

// An ADTS frame contains a complete length in its header. Refuse other media
// (e.g. WebM renamed to AAC) and incomplete audio before making a request.
export async function voiceUpload(data) {
  const invalid = () => new ServiceError('O navegador não gerou um áudio AAC válido.', 400);
  if (typeof data !== 'string' || data.length < 12 || data.length > 1600000 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw invalid();
  let raw;
  try { raw = atob(data); } catch { throw invalid(); }
  const at = i => raw.charCodeAt(i);
  let frames = 0, frequency;
  for (let i = 0; i < raw.length; frames++) {
    const rate = ({ 3: 48000, 4: 44100, 6: 24000 })[(at(i+2) >> 2) & 15];
    frequency ??= rate;
    if (!rate || frequency !== rate || i + 7 > raw.length || at(i) !== 255 || (at(i+1) & 0xf6) !== 0xf0 ||
        (at(i+2) & 1) || (at(i+3) >> 6) !== 1 || (at(i+6) & 3)) throw invalid();
    const size = ((at(i+3) & 3) << 11) | (at(i+4) << 3) | (at(i+5) >> 5);
    if (size <= 7 || i + size > raw.length || frames * 1024 > 60.5 * frequency) throw invalid();
    i += size;
  }
  if (!frames) throw invalid();
  return data;
}

export function createService({ allowLogin = false, clientFactory = () => new BrowserClient(),
  guestFactory = () => new BrowserClient(), now = Date.now, addRoutes, onExpire } = {}) {
  const { app, dispatch } = createRouter();
  const cosmetics = new CosmeticPackages();
  let current, pending, expiry, closed = false;
  let failures = [];
  function destroy() {
    clearTimeout(expiry);
    current?.client.close();
    current = undefined;
    cosmetics.clear();
  }
  function viewer(req) {
    if (current && now() - current.createdAt >= life) { destroy(); onExpire?.(); }
    req.session = current;
    return current;
  }
  function session(req, _res, next) {
    const active = viewer(req);
    if (!active) throw sessionError();
    if (req.method !== 'GET' && req.csrf !== active.csrf) throw new ServiceError('Confira a conta ativa e tente novamente.', 403);
    next();
  }
  function account(active) {
    return active ? { profile: ownProfile(active.client.profile), csrf: active.csrf } : { profile: null };
  }

  app.get('/api/viewer', (req,res) => res.json(account(viewer(req))));
  app.get('/api/session', session, (req,res) => res.json(account(req.session)));
  app.post('/api/auth/login', async (req,res) => {
    if (!allowLogin) throw new ServiceError('Esta página permite apenas a leitura pública.', 403);
    if (pending || current) throw new ServiceError('Já existe uma sessão ou entrada em andamento nesta aba.', 409);
    failures = failures.filter(start => now() - start < 15 * 60_000);
    if (failures.length >= 10) throw new ServiceError('Aguarde 15 minutos antes de tentar entrar novamente.', 429);
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email) ||
        typeof password !== 'string' || !password || password.length > 1024) {
      throw new ServiceError('Informe um e-mail e uma senha válidos.', 400);
    }
    const client = pending = clientFactory();
    try {
      await client.login(email.trim(), password);
      if (closed || client.closed || !client.profile?.uid) throw sessionError();
      current = { csrf: csrf(), client, createdAt: now() };
      expiry = setTimeout(() => { destroy(); onExpire?.(); }, life);
      expiry.unref?.();
      failures = [];
      res.json(account(current));
    } catch (error) {
      failures.push(now());
      client.close();
      throw error;
    } finally { pending = undefined; }
  });
  app.post('/api/auth/logout', session, (_req, res) => { destroy(); res.json({ ok: true }); });
  addRoutes?.(app, session);
  const disposeForum = registerForum(app, { viewer, session, guestFactory, rateLimit });
  registerChats(app, { session, rateLimit, cosmetics, voiceUpload });

  async function request(command) {
    const before = current;
    const isLogin = command?.path === '/auth/login';
    try {
      if (closed) throw sessionError();
      const data = await dispatch(command);
      if (closed || (before && current !== before && !['/viewer','/auth/logout'].includes(command.path))) throw sessionError();
      return { status: 200, data };
    } catch (err) {
      const known = err instanceof ServiceError;
      const status = known ? err.status : 400;
      if (status === 401 && before && current === before && !isLogin) destroy();
      let error = known ? err.message.slice(0, 350) : 'Não foi possível concluir a ação. Confira os dados e tente de novo.';
      if (isLogin && status === 401) error = 'O AltAmino recusou a entrada. Confira os dados ou a verificação no aplicativo.';
      return { status, data: { error, ...(Number.isFinite(err?.code) ? { code: err.code } : {}) } };
    } finally {
      if (command?.body && Object.hasOwn(command.body, 'password')) command.body.password = '';
    }
  }
  return { request, dispose() { closed = true; pending?.close(); destroy(); disposeForum(); } };
}
