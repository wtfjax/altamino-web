import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createApp } from '../../server/app.js';
import { ForumService } from './forum-service.js';

export async function setup(t, Fixture = ForumService) {
  const guest = new Fixture();
  const user = new Fixture();
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const app = createApp({ publicOrigin: origin, clientFactory: () => user, guestFactory: () => guest });
  server.on('request', app);
  t.after(() => { app.locals.dispose(); server.closeAllConnections(); server.close(); });
  let cookie = '', antiForgery = '';
  async function api(path, expected = 200, { body, anonymous, forge, from = origin } = {}) {
    const headers = { Origin: from };
    if (!anonymous && cookie) headers.Cookie = cookie;
    if (!anonymous && !forge && antiForgery) headers['X-CSRF-Token'] = antiForgery;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(origin + '/api' + path, { headers, method: body === undefined ? 'GET' : 'POST', body: JSON.stringify(body) });
    const allowed = Array.isArray(expected) ? expected : [expected];
    assert.ok(allowed.includes(res.status), path + ' deve responder ' + expected + ', respondeu ' + res.status);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.ok(!JSON.stringify(data).includes('not-forwarded'), 'campo privado ignorado');
    if (path === '/auth/login' && res.ok) {
      cookie = res.headers.get('set-cookie').split(';')[0];
      antiForgery = data.csrf;
      assert.ok(!!cookie && !!antiForgery);
    }
    return data;
  }
  return { guest, user, api,
    get: api, post: (path, body, status, extra) => api(path, status, { body, ...extra }),
    login: () => api('/auth/login', 200, { body: { email: 'offline@example.invalid', password: randomUUID() } }),
    stream: signal => fetch(origin + '/api/events', { signal, headers: { Cookie: cookie } }),
  };
}
