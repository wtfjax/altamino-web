import type { CallMode, Message } from './types';
export function channelTypeFromMessage(message: Pick<Message, 'type'>): number | null;
export function joinableStart(messages: ReadonlyArray<Pick<Message, 'type'>>, channelType: unknown): number;
export function describeSystemMessage(message: Pick<Message, 'type' | 'author' | 'extensions'>): { text: string; kind: string; channelType: number | null } | null;
export function roomDescription(channelType: unknown): { mode: CallMode; label: string } | null;
