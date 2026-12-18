import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { communityHome, themeColor } from '../server/community-navigation.js';
import { person, spaceCard } from '../server/forum-model.js';
import { safeProfile } from '../server/chat-model.js';
import { attachTheme, CommunityArt, decodeTheme } from '../server/community-art.js';
import { setup } from './support/setup.js';
import { CommunityService } from './support/community-service.js';

const fixture = t => setup(t, CommunityService);
const route = '/spaces/12/sections/';
const highlights = route + 'featured-default';
const sha = data => createHash('sha256').update(data).digest('hex');
const url = 'https://media.altamino.top/ndc-themes/x12-rev2.ndthemepack';
const manifest = { 'theme-color': '#13c667', 'titlebar-image': [{ path: 'images/icon.png' }],
  'background-image': [{ path: 'images/wrong.gif' }], 'logo': [{ path: 'images/logo.svg' }] };
const pack = files => zipSync({ 'theme_info.json': strToU8(JSON.stringify(manifest)),
  'images/icon.png': new Uint8Array([137,80,78,71,13,10,26,10]), 'images/wrong.gif': strToU8('bad'),
  'images/logo.svg': strToU8('<svg/>'), ...files });

test('A comunidade define a cor, os nomes, a ordem e a primeira aba de forma independente', async t => {
  const { get } = await fixture(t);
  const { community: one } = await get('/spaces/12');
  const { community: two } = await get('/spaces/13');
  assert.deepEqual(one.themePack, { themeColor: '#174530' });
  assert.deepEqual(one.home.tabs.map(x => x.label), ['Diretrizes', 'Destaques', 'Feed de recentes', 'Chats públicos', 'Enciclopédia', 'Categorias de tópicos']);
  assert.equal(one.home.tabs.filter(x => x.start).length, 1);
  assert.equal(one.home.tabs[1].start, true);
  assert.equal(one.home.layout, 3);
  assert.equal(one.home.members, true);
  assert.equal(one.home.chats, true);
  assert.equal(one.home.levels.length, 3);
  assert.equal(two.home.levels, null);
  assert.deepEqual(two.home.tabs.map(x => [x.kind, x.start]), [['latest-posts', true]]);
  assert.equal((await get('/spaces/14')).community.home, undefined);
  await get('/spaces/13/sections/featured-default', 404);
  await get('/spaces/14/sections/featured-default', 403);
  await get(route + 'missing', 404);
  assert.deepEqual((await get('/spaces/12/theme')).images, {});
  assert.equal((await get('/spaces/12')).community.configuration, undefined);
});

test('A navegação ignora seções indevidas, links cruzados, links privados, duplicatas e módulos desativados', () => {
  const customList = [
    { id: 'x', url: 'ndc://x12/blog/my-blog', alias: 'Meu\u202epost' },
    { id: 'bad', url: 'ndc://x13/blog/foreign' }, { id: 'unknown', url: 'ndc://unknown' },
    { id: 'secret', url: 'ndc://chat-thread/invisible', hidden: true },
    { id: 'ext', url: 'https://example.org/post' }, { id: 'unsafe', url: 'javascript:alert(1)' },
    { id: 'localhost', url: 'https://127.0.0.1/loopback' }, { id: 'disabled', url: 'ndc://wiki', enabled: false },
    { id: 'chat', url: 'ndc://x12/chat-thread/a' }, { id: 'guide', url: 'ndc://community-guideline' },
  ];
  const raw = { ndcId: 12, configuration: { page: { customList }, module: {
    featured: { enabled: false }, chat: { publicChat: { enabled: false } }, post: { enabled: false },
  }, appearance: { homePage: { navigation: [null, 'featured-default', 'post-latest-feed', 'chat-public-chats',
    { id: 'guide', isStartPage: true, alias: 'Antes de começar' }, { id: 'x', isStartPage: true },
    ...customList.map(p => p.id), 'constructor'] } } } };
  const home = communityHome(raw);
  assert.deepEqual(home.tabs, [
    { key: 'guide', kind: 'guidelines', label: 'Antes de começar', start: true },
    { key: 'x', kind: 'blog', label: 'Meupost', ref: 'my-blog' },
    { key: 'ext', kind: 'link', label: 'Link externo', url: 'https://example.org/post' },
  ]);
  assert.equal(home.posts, false);
  assert.equal(home.canBlog, false);
  raw.configuration.appearance.homePage.navigation = [];
  assert.deepEqual(communityHome(raw).tabs, []);
  assert.equal(communityHome({}).tabs[0].kind, 'featured');
  assert.equal(themeColor('red;url(x)'), undefined);
  assert.equal(themeColor('#abc'), undefined);
  assert.equal(themeColor('#0080F1'), '#0080F1');
});

test('O pacote de tema só entrega imagens locais previstas, sem HTML, SVG ou caminhos de arquivo inseguros', () => {
  const theme = decodeTheme(pack());
  assert.equal(theme.color, '#13c667');
  assert.deepEqual(Object.keys(theme.images), ['banner']);
  assert.equal(theme.images.banner.mime, 'image/png');
  assert.throws(() => decodeTheme(pack({ '../evil': strToU8('x') })));
  assert.throws(() => decodeTheme(pack({ '/absolute': strToU8('x') })));
  assert.throws(() => decodeTheme(pack({ 'theme_info.json': new Uint8Array(65537) })));
  assert.throws(() => decodeTheme(zipSync({ 'missing.json': strToU8('{}') })));
});

test('Tema de outra comunidade, endereço fora da mídia e versão incorreta são rejeitados, leituras idênticas são agrupadas', async () => {
  let reads = 0;
  const themes = new CommunityArt(async (target, options) => {
    reads++;
    assert.equal(target, url);
    assert.equal(options.redirect, 'error');
    return new Response(pack());
  });
  const make = (u, id, open, tag = sha(u)) => {
    const space = { open, ndcId: id };
    attachTheme(space, { themePack: { themePackUrl: u, themePackHash: tag } });
    return space;
  };
  for (const space of [make(url, 13, true), make(url, 12, false), make(url.replace('media.altamino.top','other.test'), 12, true),
    make(url, 12, true, 'bad')]) {
    assert.equal(space.appearanceVersion, undefined);
    assert.deepEqual((await themes.read(space)).images, {});
  }
  assert.equal(reads, 0);
  const ok = make(url, 12, true);
  assert.match(ok.appearanceVersion, /^[a-f0-9]{20}$/);
  const [a,b] = await Promise.all([themes.read(ok), themes.read(ok)]);
  assert.equal(a, b);
  assert.equal(a.color, '#13c667');
  assert.equal(await themes.read(ok), a);
  assert.equal(reads, 1);
  await assert.rejects(themes.read(make(url, 12, true, 'f'.repeat(64))), e => e.status === 422);
  themes.clear();
  assert.equal(themes.size, 0);
});

test('Destaques preservam os três fixados, capas, novos membros, arquivo e chats visíveis', async t => {
  const { login, get, guest } = await fixture(t);
  const items = await get(highlights);
  assert.equal(items.items.length, 6);
  assert.deepEqual(items.items.map(p => p.pinned), [true, true, true, false, false, false]);
  assert.equal(items.items[0].author.rank, 'Desenhista');
  assert.equal(items.items[3].author.rep, 16);
  assert.equal(items.next, 8);
  assert.equal(items.more, false);
  assert.equal((await get(highlights + '?start=6')).items.length, 0);
  const people = (await get(highlights + '?view=members')).people;
  assert.deepEqual(people.map(p => p.nickname), ['Exemplo', 'Visitante']);
  assert.deepEqual(people.map(p => p.rank), ['Desenhista', 'Leitor']);
  assert.deepEqual((await get(highlights + '?view=featured-members')).people, []);
  assert.equal((await get(highlights + '?view=archive')).items.length, 1);
  await get(highlights + '?view=chats', 403);
  await get(highlights + '?view=unknown', 404);
  await get(highlights + '?start=-1', 400);
  assert.ok(!guest.sequence.some(c => c.path.includes('speed-dial')));
  await login();
  assert.deepEqual((await get(highlights + '?view=chats')).chats.map(c => c.threadId), ['public-room']);
});

test('Diretrizes, categorias e itens da Wiki respeitam os dados e a visibilidade de cada grupo', async t => {
  const { get, guest } = await fixture(t);
  const guide = await get(route + 'guidelines');
  assert.equal(guide.local.content, 'Leia as diretrizes locais');
  assert.equal(guide.official.content, 'Diretrizes gerais');
  assert.equal(guide.partial, false);
  assert.equal(guide.pins.length, 3);
  assert.deepEqual((await get(route + 'gallery')).categories.map(c => c.title), ['Obras', 'Todas as wikis']);
  const wiki = (await get(route + 'gallery?category=cat-a')).items[0];
  assert.deepEqual([wiki.title, wiki.type, wiki.author.rank], ['Aquarela', 2, 'Desenhista']);
  assert.equal((await get(route + 'gallery?category=all')).items.length, 1);
  await get(route + 'gallery?category=secret', 404);
  await get(route + 'gallery?category=foreign', 404);
  assert.ok(!guest.sequence.some(c => c.path.includes('/secret/') || c.path.includes('/foreign/')));
  assert.deepEqual((await get(route + 'topic-categories-default')).categories, []);
});

test('Nível, faixa, moldura e progresso do autor vêm do contexto local e preservam opções de privacidade', () => {
  const raw = new CommunityService().spaces[0];
  const c = spaceCard(raw, { details: true });
  const author = { nickname: 'Membro', ndcId: 12, level: 2, reputation: 16.8, email: 'not-forwarded',
    avatarFrame: { name: 'Fitas', frameId: 'frame-a', private: true } };
  const p = person(author, c);
  assert.deepEqual([p.level, p.rank, p.rep, p.floor, p.next], [2, 'Desenhista', 16, 5, 25]);
  assert.equal(p.email, undefined);
  assert.equal(p.frame.preview, '/api/shop/12/frames/art/frame-a?start=0');
  assert.equal(person({ ...author, avatarFrame: { frameId: '9df31168-9453-4213-b234-f5413cb43353' } }, c).frame, undefined);
  assert.equal(person({ ...author, level: 3 }, c).next, undefined);
  for (const extra of [{ ndcId: 13 }, { level: -1 }, { extensions: { __disabledLevel__: true } }]) {
    const hidden = person({ ...author, ...extra }, c);
    assert.equal(hidden.level, undefined);
    assert.equal(hidden.rep, undefined);
  }
  assert.equal(person(author, { ...c, levelsEnabled: false }).level, undefined);
  const privateLevel = safeProfile({ ...author, extensions: { __disabledLevel__: true } });
  assert.equal(privateLevel.level, undefined);
  assert.equal(privateLevel.reputation, undefined);
});
