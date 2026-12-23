import { type DestinationStream } from 'pino';

export interface LogCapture {
  stream: DestinationStream;
  lines: () => Record<string, unknown>[];
}

/** An in-memory destination for tests: every line pino writes, parsed. */
export function captureLogs(): LogCapture {
  const chunks: string[] = [];
  return {
    stream: {
      write: (chunk: string) => {
        chunks.push(chunk);
      },
    },
    lines: () =>
      chunks
        .join('')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}
