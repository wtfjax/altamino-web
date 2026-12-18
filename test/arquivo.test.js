import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.js';
test('a compilação histórica mantém os cinco arquivos e o servidor abre', () => {
  const entries = Array.from(readFileSync('README.md', 'utf8').matchAll(/^- ([\w.-]+) · ([0-9a-f]{64})$/gm));
  assert.equal(entries.length,5);
  for(const [,name,expected] of entries) assert.equal(createHash('sha256').update(readFileSync('dist/assets/' + name)).digest('hex'),expected);
  const app = createApp();
  app.locals.dispose();
});
