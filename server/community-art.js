import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2.js';
import { unzipSync } from 'fflate';
import { ServiceError } from './http-client.js';
import { themeColor } from './community-navigation.js';

const MB = 1024 * 1024;
const hash = bytes => Buffer.from(sha256(typeof bytes === 'string' ? Buffer.from(bytes) : bytes)).toString('hex');
const invalid = () => new ServiceError('O tema desta comunidade está indisponível.', 422);
const roles = { banner: 'titlebar-image', header: 'titlebar-background-image', background: 'background-image', logo: 'logo' };
const descriptors = new WeakMap();

// Only accept a pack assigned to this space by the API. A request from a
// browser cannot supply a media URL, a filename, an archive or a remote host.
export function attachTheme(space, raw) {
  if (!space?.open || !raw?.themePack) return;
  const { themePackUrl: url, themePackHash: tag } = raw.themePack;
  if (typeof url !== 'string' || typeof tag !== 'string') return;
  const match = /^https:\/\/media\.altamino\.top\/ndc-themes\/(?:x([1-9]\d{0,9})|default)-rev(\d{1,10})\.ndthemepack$/.exec(url);
  if (!match || (match[1] && Number(match[1]) !== space.ndcId)) return;
  if (!/^[\da-f]{64}$/i.test(tag) && !(tag === 'altamino-default-rev1' && !match[1] && match[2] === '1')) return;
  const version = hash(url + ':' + tag).slice(0, 20);
  descriptors.set(space, { url, tag: tag.toLowerCase(), version });
  space.appearanceVersion = version;
}

function media(bytes) {
  if (!bytes || !bytes.length) return;
  const h = Buffer.from(bytes.subarray(0, 16));
  const mime = h.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png'
    : h[0] === 255 && h[1] === 216 && h[2] === 255 ? 'image/jpeg'
    : h.toString('ascii', 0, 4) === 'RIFF' && h.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp'
    : /^GIF8[79]a/.test(h.toString('ascii')) ? 'image/gif' : null;
  return mime ? { bytes: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), mime } : null;
}

export function decodeTheme(bytes) {
  if (!bytes?.length || bytes.length > 12 * MB) throw invalid();
  let count = 0, total = 0;
  const seen = new Set();
  const files = unzipSync(bytes, { filter: f => {
    const name = f.name;
    // Some mobile exporters include an empty root directory entry.
    if (name === '/' && f.originalSize === 0 && count++ < 80) return false;
    if (++count > 80 || !Number.isSafeInteger(f.originalSize) || f.originalSize < 0 ||
      (total += f.originalSize) > 28 * MB || f.originalSize > 10 * MB || name.length > 220 ||
      name.startsWith('/') || /[\\:\0]/.test(name) || name.split('/').includes('..') || seen.has(name)) throw invalid();
    seen.add(name);
    if (name === 'theme_info.json') {
      if (f.originalSize > 64 * 1024) throw invalid();
      return true;
    }
    return /^images\/[\w./-]+\.(png|webp|gif|jpe?g)$/i.test(name);
  } });
  if (!files['theme_info.json']) throw invalid();
  const info = JSON.parse(new TextDecoder().decode(files['theme_info.json']));
  const images = {};
  let size = 0;
  for (const [key, field] of Object.entries(roles)) {
    const variants = info?.[field];
    if (!Array.isArray(variants)) continue;
    for (const variant of variants.slice(0, 16)) {
      const path = variant?.path;
      if (typeof path !== 'string' || !path.startsWith('images/') || !Object.hasOwn(files, path)) continue;
      const asset = media(files[path]);
      if (!asset) continue;
      images[key] = asset;
      size += asset.bytes.length;
      break;
    }
  }
  return { images, size, color: themeColor(info?.['theme-color']) };
}

export class CommunityArt {
  cache = new Map();
  pending = new Map();
  size = 0;
  constructor(download = globalThis.fetch.bind(globalThis)) { this.download = download; }
  async read(space) {
    const descriptor = descriptors.get(space);
    if (!descriptor) return { images: {} };
    const { version } = descriptor;
    if (this.cache.has(version)) {
      const hit = this.cache.get(version);
      this.cache.delete(version);
      this.cache.set(version, hit);
      return hit;
    }
    if (this.pending.has(version)) return this.pending.get(version);
    if (this.pending.size >= 3) throw new ServiceError('Aguarde o carregamento do tema.', 429);
    const task = this.load(descriptor);
    this.pending.set(version, task);
    try { return await task; }
    catch { throw invalid(); }
    finally { this.pending.delete(version); }
  }
  async load({ url, tag, version }) {
    const res = await this.download(url, { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(14000) });
    if (!res.ok || !res.body) throw invalid();
    if (Number(res.headers.get('content-length')) > 12 * MB) { await res.body.cancel(); throw invalid(); }
    const chunks = [];
    let size = 0;
    for await (const c of res.body) {
      if ((size += c.length) > 12 * MB) throw invalid();
      chunks.push(c);
    }
    const bytes = Buffer.concat(chunks);
    // AltAmino's default themePackHash is SHA-256 of the URL, a cache key,
    // not an archive signature. Also accept a digest of the actual package.
    if (tag !== 'altamino-default-rev1' && hash(url) !== tag && hash(bytes) !== tag) throw invalid();
    const theme = decodeTheme(bytes);
    this.cache.set(version, theme);
    this.size += theme.size;
    while (this.cache.size > 18 || this.size > 36 * MB) {
      const key = this.cache.keys().next().value;
      this.size -= this.cache.get(key).size;
      this.cache.delete(key);
    }
    return theme;
  }
  clear() { this.cache.clear(); this.size = 0; }
}

export function registerCommunityArt(app, { reader, info }) {
  const themes = new CommunityArt();
  app.get('/api/spaces/:ndcId/theme', async (req, res) => {
    const c = await info(reader(req), req.params.ndcId);
    const theme = await themes.read(c);
    const base = '/api/spaces/' + c.ndcId + '/theme/';
    const images = Object.fromEntries(Object.keys(theme.images).map(key => [key, base + key + '?v=' + c.appearanceVersion]));
    res.json({ images, color: theme.color });
  });
  app.get('/api/spaces/:ndcId/theme/:asset', async (req, res) => {
    const c = await info(reader(req), req.params.ndcId);
    const key = req.params.asset;
    if (!Object.hasOwn(roles, key) || !c.appearanceVersion || req.query.v !== c.appearanceVersion) return res.status(404).end();
    const asset = (await themes.read(c)).images[key];
    if (!asset) return res.status(404).end();
    res.type(asset.mime).set('X-Content-Type-Options', 'nosniff').send(asset.bytes);
  });
  return () => themes.clear();
}
