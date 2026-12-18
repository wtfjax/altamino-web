export function readFormats(room: unknown): Promise<{rx: string; tx: string} | null>;
export function codecLabels(report: unknown, direction: string): string[];
