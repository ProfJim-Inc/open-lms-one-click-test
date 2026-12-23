import { pino, type DestinationStream, type Logger } from 'pino';
import { resolveLevel } from './level.js';
import { REDACT_PATHS } from './redact-paths.js';
import { traceMixin } from './trace-mixin.js';

export interface LoggerOptions {
  service: string;
  level?: string;
  /** Where lines go; stdout when omitted. Tests pass a capture stream. */
  destination?: DestinationStream;
}

export function createLogger({ service, level, destination }: LoggerOptions): Logger {
  return pino(
    {
      level: level ?? resolveLevel(process.env),
      base: { service },
      redact: { paths: [...REDACT_PATHS] },
      mixin: traceMixin,
    },
    destination ?? pino.destination(1),
  );
}
