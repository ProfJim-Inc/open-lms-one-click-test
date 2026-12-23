import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../create-logger.js';
import { resolveLevel } from '../level.js';

describe('resolveLevel', () => {
  it.each([
    [{}, 'info'],
    [{ NODE_ENV: 'production' }, 'info'],
    [{ NODE_ENV: 'development' }, 'debug'],
    [{ LOG_LEVEL: 'warn' }, 'warn'],
    [{ LOG_LEVEL: 'error', NODE_ENV: 'development' }, 'error'],
    [{ LOG_LEVEL: '' }, 'info'],
  ])('reads %o as %s', (env, level) => {
    expect(resolveLevel(env)).toBe(level);
  });
});

describe('createLogger level', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('takes LOG_LEVEL from the environment', () => {
    vi.stubEnv('LOG_LEVEL', 'warn');
    expect(createLogger({ service: 'test' }).level).toBe('warn');
  });

  it('lets an explicit level win over the environment', () => {
    vi.stubEnv('LOG_LEVEL', 'warn');
    expect(createLogger({ service: 'test', level: 'error' }).level).toBe('error');
  });
});
