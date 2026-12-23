import { describe, expect, it } from 'vitest';
import { createLogger } from '../create-logger.js';
import { captureLogs } from '../testing.js';

describe('createLogger', () => {
  it('writes one JSON line per call, tagged with the service', () => {
    const capture = captureLogs();
    createLogger({ service: 'api', destination: capture.stream }).info({ port: 4000 }, 'listening');
    expect(capture.lines()).toEqual([
      expect.objectContaining({ service: 'api', port: 4000, msg: 'listening', level: 30 }),
    ]);
  });

  it('gives a child logger its module name', () => {
    const capture = captureLogs();
    const logger = createLogger({ service: 'api', destination: capture.stream });
    logger.child({ module: 'personalization' }).info('ranked');
    expect(capture.lines()[0]).toMatchObject({ service: 'api', module: 'personalization' });
  });

  it('drops lines below the level', () => {
    const capture = captureLogs();
    createLogger({ service: 'api', level: 'warn', destination: capture.stream }).info('hidden');
    expect(capture.lines()).toEqual([]);
  });
});
