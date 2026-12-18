import { allowsAccount } from '../direct/policy.js';

const mode = import.meta.env.MODE === 'production' ? 'static' : import.meta.env.MODE;
export const extension = mode === 'extension';
export const direct = extension || mode === 'static' || mode === 'pages' || mode === 'portable';
export const calls = !direct || extension;
export const portable = mode === 'portable';
export const pages = mode === 'pages' || (direct && typeof location !== 'undefined' && /(^|\.)github\.io\.?$/i.test(location.hostname));
export const canSignIn = !direct || (typeof location !== 'undefined' &&
  (extension ? /^(chrome|moz)-extension:$/.test(location.protocol) : portable ? location.protocol === 'file:' : allowsAccount(mode, location.origin)));
const resources = typeof __PORTABLE_ASSETS__ === 'undefined' ? undefined : __PORTABLE_ASSETS__;
export function artwork(path: string) {
  if (resources?.[path]) return resources[path];
  return direct ? '.' + path : path;
}
