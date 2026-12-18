import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import project from '../package.json' with { type: 'json' };
import { AltAmino, ServiceError } from './upstream.js';
import { scope, normalizePlaylist, validateMediaUrl, youtubeVideoId } from './protocol.js';
import { AudioMedia, byteRange, voiceUpload } from './audio.js';
import { CosmeticPackages } from './cosmetics.js';
import { address, registerChats } from './chat-routes.js';
import { registerForum } from './forum.js';
import { ownProfile, safePacket } from './chat-model.js';

const SESSION_AGE = 8 * 60 * 60 * 1000;
// Cookies are shared across ports. Keep this client independent of the chat prototype.
const cookieName = process.env.PORT === '4319' ? 'altamino_web_session_4319' : 'altamino_web_session';
const sessionId = req => req.headers.cookie?.split(';').map(p => p.trim())
  .find(p => p.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
const token = () => randomBytes(32).toString('hex');


export function createApp({ clientFactory = () => new AltAmino({ rtcTransport: process.env.AAW_RTC_TRANSPORT }), guestFactory = () => new AltAmino(), publicOrigin, serviceOrigin = process.env.RENDER_EXTERNAL_URL, dev = false } = {}) {
  const app = express();
  const sessions = new Map();
  const audioMedia = new AudioMedia();
  const cosmetics = new CosmeticPackages();
  const origins = new Set([publicOrigin || `http://127.0.0.1:${process.env.PORT || 4318}`]);
  if (!publicOrigin) origins.add(`http://localhost:${process.env.PORT || 4318}`);
  if (dev) { origins.add('http://127.0.0.1:5174'); origins.add('http://localhost:5174'); }
  const hosts = new Set([...origins].map(origin => new URL(origin).host));
  // Render routes the Vercel rewrite using its own Host. It does not become
  // an allowed browser Origin, and cannot relax the CSRF checks below.
  if (serviceOrigin) {
    const service = new URL(serviceOrigin);
    if (service.protocol !== 'https:' || service.username || service.password || service.pathname !== '/') throw new Error('Invalid service origin');
    hosts.add(service.host);
  }
  const secure = process.env.COOKIE_SECURE === 'true' || publicOrigin?.startsWith('https://');
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'], mediaSrc: ["'self'", 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://rtc.kioraa.xyz', 'wss://rtc.kioraa.xyz', 'https://*.agora.io', 'wss://*.agora.io', 'https://*.agoraio.cn', 'wss://*.agoraio.cn', 'https://*.sd-rtn.com', 'wss://*.sd-rtn.com'],
      workerSrc: ["'self'", 'blob:'], objectSrc: ["'none'"], frameSrc: ["'none'"],
      upgradeInsecureRequests: secure ? [] : null,
    } },
    crossOriginEmbedderPolicy: false,
    strictTransportSecurity: secure ? undefined : false,
  }));
  app.use((req, res, next) => {
    const host = req.get('host');
    if (!hosts.has(host)) return res.status(403).json({ error: 'Host não autorizado.' });
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=()');
    next();
  });
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.get('sec-fetch-site') === 'cross-site' || (req.get('origin') && !origins.has(req.get('origin')))) {
        return res.status(403).json({ error: 'Origem não autorizada.' });
      }
      if (!req.is('application/json')) return res.status(415).json({ error: 'Envie JSON.' });
    }
    next();
  });
  app.use(express.json({ limit: '12mb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Muitas solicitações. Aguarde um minuto.' } }));

  function destroy(id) {
    const s = sessions.get(id);
    if (!s) return;
    s.client.close();
    audioMedia.clearSession(id);
    for (const response of s.streams) response.end();
    sessions.delete(id);
  }

  function viewer(req) {
    const id = sessionId(req);
    const s = id && sessions.get(id);
    if (!s || Date.now() - s.createdAt > SESSION_AGE) {
      if (id) destroy(id);
      return null;
    }
    req.session = s;
    req.sessionId = id;
    return s;
  }
  function session(req, res, next) {
    const s = viewer(req);
    if (!s) return res.status(401).json({ error: 'Entre na sua conta para continuar.' });
    if (!['GET', 'HEAD'].includes(req.method) && req.get('x-csrf-token') !== s.csrf) {
      return res.status(403).json({ error: 'Recarregue a página e tente novamente.' });
    }
    next();
  }

  app.get('/api/status', (_req, res) => res.json({
    name: 'AltAmino Web', version: project.version, experimental: true,
    source: { package: 'com.altamino.amino.master', version: '3.4.33730' },
    service: 'service.altamino.top', rtc: 'rtc.kioraa.xyz',
    compatibility: 'Cliente independente. Interoperabilidade de chamadas e projeção com Android em validação.',
  }));

  app.post('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true,
    standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Aguarde 15 minutos antes de tentar entrar novamente.' } }),
  async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || !password || password.length > 1024) {
      throw new ServiceError('Informe um e-mail e uma senha válidos.', 400);
    }
    if (sessions.size >= 100) throw new ServiceError('Limite de sessões atingido. Tente mais tarde.', 503);
    const client = clientFactory();
    try {
      const profile = await client.login(email.trim(), password);
      if (typeof req.body.password === 'string') req.body.password = '';
      const old = sessionId(req);
      if (old) destroy(old);
      const id = token(), csrf = token();
      const s = { csrf, client, createdAt: Date.now(), streams: new Set() };
      sessions.set(id, s);
      const emit = (event, data) => {
        const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        for (const response of s.streams) {
          if (response.writableLength > 1024 * 1024) { response.end(); s.streams.delete(response); }
          else response.write(line);
        }
      };
      client.on('packet', packet => emit('packet', safePacket(packet)));
      client.on('status', data => emit('status', data));
      res.cookie(cookieName, id, { httpOnly: true, secure: Boolean(secure), sameSite: 'strict', path: '/api', maxAge: SESSION_AGE });
      res.json({ profile: ownProfile(profile), csrf });
    } catch (error) { client.close(); throw error; }
    finally { if (req.body) req.body.password = ''; }
  });

  app.get('/api/viewer', (req, res) => {
    const s = viewer(req);
    res.json(s ? { profile: ownProfile(s.client.profile), csrf: s.csrf } : { profile: null });
  });
  app.get('/api/session', session, (req, res) => res.json({ profile: ownProfile(req.session.client.profile), csrf: req.session.csrf }));
  app.post('/api/auth/logout', session, (req, res) => {
    destroy(req.sessionId);
    res.clearCookie(cookieName, { path: '/api' });
    res.json({ ok: true });
  });
  app.get('/api/events', session, (req, res) => {
    if (req.session.streams.size >= 5) return res.status(429).end();
    res.set({ 'Content-Type': 'text/event-stream', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(`event: status\ndata: ${JSON.stringify({ connected: req.session.client.socket?.readyState === 1 })}\n\n`);
    req.session.streams.add(res);
    const keep = setInterval(() => res.write(': keepalive\n\n'), 20000);
    req.on('close', () => { clearInterval(keep); req.session.streams.delete(res); });
    req.session.client.connect().catch(error => {
      if (!res.writableEnded) res.write(`event: status\ndata: ${JSON.stringify({ connected: false, error: error.message })}\n\n`);
    });
  });

  const disposeForum = registerForum(app, { viewer, session, guestFactory, rateLimit });
  registerChats(app, { session, rateLimit, cosmetics, voiceUpload });
  app.get('/api/chats/:id/messages/:messageId/audio', session, async (req, res) => {
    const { ndcId, threadId } = address(req);
    const bytes = await audioMedia.get(req.session.client, req.sessionId, ndcId, threadId, req.params.messageId);
    const range = byteRange(req.get('range'), bytes.length);
    res.set({ 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Disposition': 'inline; filename="mensagem-de-voz.wav"' });
    if (!range) return res.status(416).set('Content-Range', `bytes */${bytes.length}`).end();
    if (range.partial) res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${bytes.length}`);
    res.set('Content-Length', String(range.end - range.start + 1)).end(bytes.subarray(range.start, range.end + 1));
  });

  app.post('/api/rtc/join', session, async (req, res) => {
    const { ndcId, threadId } = address(req);
    scope(ndcId);
    if (!['voice', 'video', 'projection'].includes(req.body.mode) || typeof req.body.start !== 'boolean') {
      throw new ServiceError('Tipo de chamada inválido.', 400);
    }
    res.json(await req.session.client.joinCall({ ndcId, threadId, mode: req.body.mode, start: req.body.start, audience: Boolean(req.body.audience) }));
  });
  app.post('/api/rtc/leave', session, async (req, res) => {
    await req.session.client.leaveCall(); res.json({ ok: true });
  });
  app.post('/api/rtc/token', session, async (req, res) => res.json(await req.session.client.renewCall()));
  app.post('/api/rtc/presenter', session, async (req, res) => res.json(await req.session.client.requestPresenter(address(req))));
  app.post('/api/rtc/presenter/accept', session, async (req, res) => res.json(await req.session.client.requestPresenter(address(req), true)));
  app.post('/api/rtc/presenter/cancel', session, async (req, res) => { await req.session.client.cancelPresenter(address(req)); res.json({ ok: true }); });
  function activeAddress(req) {
    const call = req.session.client.activeCall;
    if (!call || call.mode !== 'projection') throw new ServiceError('Entre em uma sala de projeção.', 409);
    return { ndcId: call.ndcId, threadId: call.threadId };
  }
  app.get('/api/rtc/playlist', session, async (req, res) => {
    const result = await req.session.client.rpc('playlist', activeAddress(req));
    res.json({ playlist: result.playlist || { items: [], currentItemIndex: 0, currentItemStatus: 1 } });
  });
  app.post('/api/rtc/playlist', session, async (req, res) => {
    const playlist = normalizePlaylist(req.body.playlist);
    await req.session.client.rpc('setPlaylist', { ...activeAddress(req), playlist });
    res.json({ playlist });
  });
  app.post('/api/rtc/media/resolve', session, async (req, res) => {
    const call = activeAddress(req);
    const url = validateMediaUrl(req.body.url);
    const videoId = youtubeVideoId(url);
    if (!videoId) return res.json({ status: 'ready', type: 1, url, playbackUrl: url });
    const result = await req.session.client.request(`${scope(call.ndcId)}/media/youtube/${videoId}?nocache=1`);
    const video = result.youtube;
    if (!video || !['ready', 'pending', 'failed'].includes(video.status)) throw new ServiceError('Resposta inválida do serviço de vídeos.');
    res.json({ status: video.status, type: 2, videoId, url: `https://www.youtube.com/watch?v=${videoId}`,
      ...(video.status === 'ready' ? { playbackUrl: validateMediaUrl(video.url), duration: video.duration || 0 } : {}),
      ...(video.status === 'failed' ? { message: String(video.message || 'Vídeo indisponível.').slice(0, 200) } : {}),
    });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  const dist = fileURLToPath(new URL('../dist-web/', import.meta.url));
  app.use(express.static(dist));
  app.get('/{*path}', (_req, res) => res.sendFile(dist + 'index.html'));
  app.use((error, req, res, _next) => {
    if (error instanceof ServiceError && error.status === 401 && req.sessionId) destroy(req.sessionId);
    const status = error instanceof ServiceError ? error.status : error.type === 'entity.too.large' ? 413 : 400;
    const message = error instanceof ServiceError ? error.message : error.type === 'entity.too.large' ? 'Arquivo muito grande.' : 'Dados inválidos. Confira os campos e tente novamente.';
    res.status(status).json({ error: message.slice(0, 350), ...(error instanceof ServiceError ? { code: error.code } : {}) });
  });
  const timer = setInterval(() => {
    for (const [id, s] of sessions) if (Date.now() - s.createdAt > SESSION_AGE) destroy(id);
  }, 60000);
  timer.unref();
  app.locals.dispose = () => { clearInterval(timer); for (const id of sessions.keys()) destroy(id); disposeForum(); audioMedia.clear(); cosmetics.clear(); };
  return app;
}
