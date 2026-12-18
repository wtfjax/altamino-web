import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Carregue o mesmo TSX da aplicação sem ouvir uma porta nem iniciar uma sessão.
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, esbuild: { jsx: 'automatic' },
});
after(() => vite.close());
const { default: Header } = await vite.ssrLoadModule('/src/NativeCallHeader.tsx');
const users = [
  { channelUid: 1, joinRole: 1, isHost: true, userProfile: { uid: 'unit-host', nickname: 'Unit host' } },
  { channelUid: 2, joinRole: 1, userProfile: { uid: 'unit-speaker', nickname: 'Unit speaker' } },
  { channelUid: 3, joinRole: 2, userProfile: { uid: 'unit-listener', nickname: 'Unit listener' } },
];
function render(speakingIds = [], connected = true) {
  return renderToStaticMarkup(createElement(Header, { users, speakingIds, connected, error: '', onControls() {}, onAudio() {}, onReconnect() {} }));
}
test('cabeçalho real põe anfitrião antes da faixa e apresentadores abaixo', () => {
  const html = render();
  assert.ok(html.indexOf('native-host-label') < html.indexOf('native-call-audience'));
  assert.ok(html.indexOf('native-call-audience') < html.indexOf('native-voice-presenters'));
  assert.match(html, /Anfitrião/);
});
test('header não desenha bordas de fala sem evento RTC e remove ao cessar atividade', () => {
  assert.equal(render().includes('native-speaking-ring'), false);
  assert.equal(render(['unit-speaker']).includes('native-speaking-ring'), true);
  assert.equal(render([]).includes('native-speaking-ring'), false);
});
test('header não destaca fala quando o transporte está desconectado', () => {
  assert.equal(render(['unit-host', 'unit-speaker'], false).includes('native-speaking-ring'), false);
});
test('header visual não monta outro player nem solicita captura', () => {
  const html = render();
  assert.doesNotMatch(html, /<audio|<video|getUserMedia|fake|demo/i);
  assert.match(html, /3 pessoas na sala/);
});

test('controles exibem a arte de convite e o sinal de mudo apenas com estado confirmado', () => {
  const renderState = connected => renderToStaticMarkup(createElement(Header, { users, connected, error:'',
    speakingIds:['unit-host'], mutedIds:['1','3'], onInvite(){}, onProfile(){}, onControls(){}, onAudio(){}, onReconnect(){} }));
  const html = renderState(true);
  assert.match(html,/ic_rtc_invite.png/);
  assert.match(html,/Convidar membro/);
  assert.match(html,/Ver perfil de Unit host/);
  assert.equal(html.match(/class="apk-icon aa-mute-badge"/g)?.length,1);
  assert.doesNotMatch(html,/native-speaking-ring/);
  assert.doesNotMatch(renderState(false),/aa-mute-badge/);
});
