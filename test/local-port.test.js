import { test } from 'node:test';
import assert from 'node:assert/strict';
import project from '../package.json' with { type: 'json' };
import { localPort } from '../server/local-port.js';

function options(first, second) {
  return async (url, request) => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:431[89]\/api\/status$/);
    assert.equal(request.redirect, 'error');
    assert.equal(request.credentials, 'omit');
    const version = new URL(url).port === '4318' ? first : second;
    if (!version) throw new Error('offline', { cause: { code: 'ECONNREFUSED' } });
    const name = version === 'unknown' ? 'Outro aplicativo' : 'AltAmino Web';
    return Response.json({ name, version, source: { package: 'com.altamino.amino.master' } });
  };
}

test('iniciador preserva a versão anterior e não cria instâncias repetidas', async () => {
  const current = project.version;
  assert.deepEqual(await localPort(options()), { port: 4318, running: false });
  assert.deepEqual(await localPort(options(current)), { port: 4318, running: true });
  assert.deepEqual(await localPort(options('0.4.0')), { port: 4319, running: false });
  assert.deepEqual(await localPort(options('0.4.0', current)), { port: 4319, running: true });
  assert.deepEqual(await localPort(options(null, current)), { port: 4319, running: true });
});
test('iniciador não abre um programa desconhecido nem substitui versões em uso', async () => {
  await assert.rejects(localPort(options('unknown')), /4318/);
  await assert.rejects(localPort(options('0.4.0', 'unknown')), /4319/);
  await assert.rejects(localPort(options('0.4.0', '0.3.0')), /4319/);
});
