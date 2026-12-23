import { describe, expect, it } from 'vitest';
import { connectorName, mcpAllowedOrigins, mcpEnabled, mcpSwitchLine } from '../settings.js';

describe('MCP_ENABLED', () => {
  it('is off when it is not set', () => {
    expect(mcpEnabled({})).toBe(false);
  });

  it.each(['false', '', '1', 'yes', 'TRUE', 'on', ' true'])('is off for %j', (value) => {
    expect(mcpEnabled({ MCP_ENABLED: value })).toBe(false);
  });

  it('is on only for true', () => {
    expect(mcpEnabled({ MCP_ENABLED: 'true' })).toBe(true);
  });
});

describe('LMS_NAME', () => {
  it('names the connector after the install, and says that it is the LMS', () => {
    expect(connectorName({ LMS_NAME: ' Acme ' })).toBe('Acme LMS');
  });

  it.each(['Acme LMS', 'Acme lms', 'LMS'])('does not say LMS twice for %j', (value) => {
    expect(connectorName({ LMS_NAME: value })).toBe(value);
  });

  it('still says LMS when a name only ends in those letters', () => {
    expect(connectorName({ LMS_NAME: 'Helms' })).toBe('Helms LMS');
  });

  it.each([undefined, '', '  '])('is Open LMS for %j', (value) => {
    expect(connectorName({ LMS_NAME: value })).toBe('Open LMS');
  });
});

describe('the start-up line', () => {
  it.each([
    [true, 'mcp endpoint on at /mcp'],
    [false, 'mcp endpoint off'],
  ])('says whether MCP is on (%s)', (enabled, msg) => {
    expect(mcpSwitchLine(enabled)).toEqual({ level: 'info', msg, mcpEnabled: enabled });
  });
});

describe('MCP_ALLOWED_ORIGINS', () => {
  it.each([undefined, '', ' , '])('allows no origin for %j', (value) => {
    expect(mcpAllowedOrigins({ MCP_ALLOWED_ORIGINS: value })).toEqual([]);
  });

  it('reads a comma-separated list, trimmed, without empty entries', () => {
    const value = ' https://lms.example.test, http://localhost:3000 ,';
    expect(mcpAllowedOrigins({ MCP_ALLOWED_ORIGINS: value })).toEqual([
      'https://lms.example.test',
      'http://localhost:3000',
    ]);
  });
});
