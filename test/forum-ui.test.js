import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as el } from 'react';
import { renderToStaticMarkup as render } from 'react-dom/server';
import { createServer } from 'vite';

// Carregue o mesmo TSX da aplicação sem ouvir uma porta nem iniciar uma sessão.
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, esbuild: { jsx: 'automatic' },
});
after(() => vite.close());
const { ForumContext } = await vite.ssrLoadModule('/src/forum/shared.tsx');
const { PostCard } = await vite.ssrLoadModule('/src/forum/Posts.tsx');
const { Coins, Store } = await vite.ssrLoadModule('/src/BrandIcons.tsx');
const { chatPerson } = await vite.ssrLoadModule('/src/forum/Profile.tsx');
const { Nickname } = await vite.ssrLoadModule('/src/NativePresentation.tsx');
const author = { uid: 'pessoa', nickname: 'Lia', level: 8, reputation: 450, icon: 'https://example.test/lia.png' };
const post = { community: { name: 'Arte e Desenho', ndcId: 37, public: true }, author,
  id: 'arte', title: 'Estudos', content: 'Estudo de cor', images: [], date: '2026-01-10T20:00:00Z',
  vote: 0, votes: 2, comments: 1, type: 0 };
function card({ communityId = 37, compact = false, full = false, vote = 0 } = {}) {
  const value = { communityId, compact, postState: item => item, saved: [], isMember: () => true };
  return render(el(ForumContext.Provider, { value }, el(PostCard, { value: { ...post, vote }, full })));
}
test('autor, foto, nível, horário e comunidade aparecem na ordem certa nos posts da comunidade', () => {
  for (const html of [card(), card({ compact: true }), card({ communityId: 0, full: true })]) {
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.match(header, /aa-avatar-link.*lia\.png.*aa-first-author.*>Lia<.*Nível 8.*<time.*em <bdi>Arte e Desenho/);
    assert.doesNotMatch(header, /por Lia/);
  }
  assert.match(card({ communityId: 0 }), /class="aa-space-link".*por Lia/);
});
test('ações do post têm coração reversível, comentário, compartilhar e menu, sem voto negativo', () => {
  const html = card();
  assert.match(html, /aria-label="Curtir".*aria-pressed="false".*ic_vote_none\.png.*1 comentário.*ic_comment\.png.*Compartilhar.*ic_share_grey\.png.*Mais opções do post.*ic_share_more\.png/);
  assert.doesNotMatch(html, /voto negativo|downvote|votar contra/i);
  assert.match(card({ vote: 1 }), /Descurtir.*aria-pressed="true".*ic_vote_heart\.png/);
});
test('as moedas usam as duas artes do APK e a loja oferece GIF e alternativa sem animação', () => {
  assert.match(render(el(Coins, { size: 16 })), /amino_coin_small\.png/);
  assert.match(render(el(Coins)), /amino_coin_big\.png/);
  assert.match(render(el(Store)), /prefers-reduced-motion: reduce.*ic_sticker_store\.png.*drawer_store\.gif/);
});
test('a prévia do chat global não exibe o nível nem a reputação de outra comunidade', () => {
  const local = chatPerson(author, 37, 'Arte e Desenho');
  const global = chatPerson(author, 0);
  assert.equal(local.level, 8);
  assert.equal(local.rep, 450);
  assert.equal(global.level, undefined);
  assert.equal(global.rep, undefined);
  assert.equal(global.uid, local.uid);
  assert.match(render(el(Nickname, { profile: author, showLevel: true })), /ranking_badge_small_lvl8.png/);
  assert.doesNotMatch(render(el(Nickname, { profile: author, showLevel: false })), /level-badge/);
});
