import { describe, expect, it } from 'vitest';
import { contextInstallMode, installModeOf } from '../install-mode.js';

describe('installModeOf', () => {
  it.each(['connected', 'internal-only'])('keeps the known mode %s', (mode) => {
    expect(installModeOf(mode)).toBe(mode);
  });

  // Failing closed: a typo must never send learner data out of the network.
  it.each([undefined, '', 'Connected', ' connected', 'on', 'true', 42, null])(
    'treats %j as internal-only',
    (value) => {
      expect(installModeOf(value)).toBe('internal-only');
    },
  );
});

describe('contextInstallMode', () => {
  it('reads CONTEXT_INSTALL_MODE', () => {
    expect(contextInstallMode({ CONTEXT_INSTALL_MODE: 'connected' })).toBe('connected');
  });

  it('is internal-only when the setting is missing', () => {
    expect(contextInstallMode({})).toBe('internal-only');
  });

  it('is internal-only when the setting holds an unknown mode', () => {
    expect(contextInstallMode({ CONTEXT_INSTALL_MODE: 'everywhere' })).toBe('internal-only');
  });
});
