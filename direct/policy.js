// Kept separate from login UI. The worker enforces its own restriction, even
// if a message comes from code that did not pass through the login dialog.
export function allowsAccount(mode, origin) {
  if (mode === 'pages') return false;
  if (mode === 'portable') return origin === 'null' || origin === 'file://';
  if (mode !== 'static') return false;
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (host === 'github.io' || host.endsWith('.github.io')) return false;
    return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(host));
  } catch { return false; }
}
