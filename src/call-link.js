// The extension accepts only a community, a thread and a preference. A link
// never conveys an account, a membership grant or consent to transmit audio.
export function readCallLink(fragment) {
  if (typeof fragment !== 'string') return null;
  const match = /^#chats\?call=(0|[1-9]\d{0,9})\/([a-zA-Z0-9_-]{1,100})\/(listen|speak)$/.exec(fragment);
  if (!match) return null;
  return { ndcId: Number(match[1]), threadId: match[2], intent: match[3] };
}

export function callLink(ndcId, threadId, intent) {
  const path = String(ndcId) + '/' + threadId + '/' + intent;
  const parsed = readCallLink('#chats?call=' + path);
  return parsed && parsed.ndcId === ndcId && parsed.threadId === threadId && parsed.intent === intent ? path : '';
}

// The response contains no extension identifier, permissions or account data.
// Listen before pinging so document_start and a later install both work.
export function observeCallExtension(doc, notify, grace = 350) {
  let timer;
  let disposed = false;
  function ready() {
    if (disposed) return;
    clearTimeout(timer);
    notify('ready');
  }
  function check() {
    if (disposed || doc.hidden) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (!disposed) notify('missing'); }, grace);
    doc.dispatchEvent(new Event('aa:calls-check'));
  }
  doc.addEventListener('aa:calls-ready', ready);
  doc.addEventListener('visibilitychange', check);
  doc.defaultView?.addEventListener('focus', check);
  check();
  return () => {
    disposed = true;
    clearTimeout(timer);
    doc.removeEventListener('aa:calls-ready', ready);
    doc.removeEventListener('visibilitychange', check);
    doc.defaultView?.removeEventListener('focus', check);
  };
}
