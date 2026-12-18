import type { Feed } from './model';
export function nextBatch(pages: Feed[]): { group: number; start: number } | null;
