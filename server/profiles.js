import { scope, identifier } from './protocol.js';
import { ServiceError } from './http-client.js';
import { person, positiveId, postCard } from './forum-model.js';

const unavailable = () => new ServiceError('Este perfil não está disponível.', 404);
const path = '/api/profiles/:ndcId/:uid';
const size = 12;

export function registerProfiles(app, { session, reader, info, read, pageOffset, rows, rememberContact }) {
  // The upstream GET records a visit. Require a deliberate, CSRF-protected action,
  // and collapse concurrent requests by the same viewer.
  app.post(path + '/visit', session, async (req, res) => {
    const client = req.session.client;
    const uid = identifier(req.params.uid);
    const ndcId = req.params.ndcId === '0' ? 0 : positiveId(req.params.ndcId);
    const c = ndcId ? await info(client, ndcId) : { ndcId: 0, joined: true };
    const endpoint = scope(ndcId) + '/user-profile/' + uid;
    const result = await read(client, 'visit:' + endpoint, 20, async () => {
      const { userProfile: raw } = await client.request(endpoint);
      const view = person(raw, c, true);
      if (view.uid !== uid || view.ndcId !== ndcId || !raw?.nickname) throw unavailable();
      const canChat = c.joined && uid !== client.profile.uid;
      if (canChat) rememberContact(client, ndcId, raw);
      return { person: view, canChat };
    });
    res.json(result);
  });

  app.get(path + '/posts', async (req, res) => {
    const client = reader(req);
    const uid = identifier(req.params.uid);
    const start = pageOffset(req.query.start);
    const c = await info(client, positiveId(req.params.ndcId));
    const endpoint = scope(c.ndcId) + '/blog?type=user-all&uid=' + uid + '&start=' + start + '&size=' + size;
    const data = await read(client, endpoint, 25, () => client.request(endpoint));
    const list = rows(data, 'blogList');
    const posts = list.map(row => postCard(row, c)).filter(p => p?.author.uid === uid && p.author.ndcId === c.ndcId)
      .map(({ id, images, title, content, date, comments, votes }) => ({
        id, cover: images[0]?.url, title, content: content.slice(0, 140), date, comments, votes,
      }));
    const next = start + list.length;
    res.json({ posts, next, more: list.length > 0 && next <= 10000 && (data.paging
      ? Boolean(data.paging.nextPageToken) : list.length === size) });
  });
}
