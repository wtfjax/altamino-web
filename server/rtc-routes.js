import { address } from './chat-routes.js';
import { scope, normalizePlaylist, validateMediaUrl, youtubeVideoId } from './protocol.js';
import { ServiceError } from './http-client.js';

export function registerRtc(app, session) {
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
}
