// Isolated script for the deployment only. It never reads form fields,
// messages, cookies, or the site's session, even when it runs at sign-in.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const match = api.runtime.getManifest().content_scripts[0].matches[0];
  if (window !== window.top || location.origin + '/*' !== match) return;

  function available() {
    try { return !!api.runtime.id && !!api.runtime.getURL('index.html'); }
    catch { return false; } // Extension was removed or reloaded.
  }
  function announce() {
    if (available()) document.dispatchEvent(new Event('aa:calls-ready'));
  }
  if (globalThis.__aaCallsListener) { announce(); return; }
  globalThis.__aaCallsListener = true;
  document.addEventListener('aa:calls-check', announce);
  announce();
  let opening = false;
  document.addEventListener('click', async event => {
    if (opening || !event.isTrusted || event.button !== 0 || !available()) return;
    const action = event.target?.closest?.('button[data-aa-calls]');
    if (!action || action.disabled || !action.isConnected) return;
    const room = action.getAttribute('data-aa-calls');
    if (typeof room !== 'string' || room.length > 120) return;
    opening = true;
    try {
      const opened = await api.runtime.sendMessage({ action:'aa-open', room });
      if (opened !== true) throw new Error();
    } catch {
      document.dispatchEvent(new Event('aa:calls-failed'));
    } finally { opening = false; }
  }, true);
})();
