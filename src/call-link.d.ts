export type Intent = 'listen' | 'speak';
export type CallLink = { ndcId: number; threadId: string; intent: Intent };
export type AddonState = 'checking' | 'ready' | 'missing';
export function readCallLink(fragment: unknown): CallLink | null;
export function callLink(ndcId: number, threadId: string, intent: Intent): string;
export function observeCallExtension(doc: Document, notify: (state: AddonState) => void, grace?: number): () => void;
