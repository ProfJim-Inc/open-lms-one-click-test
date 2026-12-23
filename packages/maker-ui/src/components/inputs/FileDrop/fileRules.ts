const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** Bytes as a short size: 512 B, 2 KB, 1.5 MB. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${Number(value.toFixed(1))} ${UNITS[unit]}`;
}

function acceptTokens(accept: string): string[] {
  return accept
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function matchesToken(file: File, token: string): boolean {
  if (token.startsWith('.')) {
    return file.name.toLowerCase().endsWith(token);
  }
  if (token.endsWith('/*')) {
    return file.type.startsWith(token.slice(0, -1));
  }
  return file.type === token;
}

/** Same rules as the native `accept` attribute: extensions, `type/*` and exact MIME types. */
export function matchesAccept(file: File, accept: string): boolean {
  const tokens = acceptTokens(accept);
  return tokens.length === 0 || tokens.some((token) => matchesToken(file, token));
}

export interface FileMessages {
  type: (file: File, accept: string) => string;
  size: (file: File, maxBytes: number) => string;
}

export const defaultFileMessages: FileMessages = {
  type: (file, accept) =>
    `${file.name} is not an accepted file type (${acceptTokens(accept).join(', ')}).`,
  size: (file, maxBytes) =>
    `${file.name} is ${formatBytes(file.size)}; the limit is ${formatBytes(maxBytes)}.`,
};

export interface FileLimits {
  accept?: string;
  maxBytes?: number;
  messages: FileMessages;
}

/** The first rule a file breaks, as a message, or null when it passes. */
export function checkFile(file: File, { accept, maxBytes, messages }: FileLimits): string | null {
  if (accept && !matchesAccept(file, accept)) {
    return messages.type(file, accept);
  }
  if (maxBytes !== undefined && file.size > maxBytes) {
    return messages.size(file, maxBytes);
  }
  return null;
}
