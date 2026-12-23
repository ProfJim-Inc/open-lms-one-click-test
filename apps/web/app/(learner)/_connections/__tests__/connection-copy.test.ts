import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { connection } from '../../../../test/connections';
import { connectorOf } from '../connection-copy';

const PUBLIC = join(import.meta.dirname, '../../../../public');
const other = connectorOf(connection({ provider: 'other' }));

describe('a connector of the project', () => {
  it.each([
    'google_drive',
    'onedrive',
    'notion',
    'google_calendar',
    'outlook_calendar',
    'jira',
    'linear',
    'github',
    'salesforce',
    'hubspot',
  ])('has its own words and picture: %s', (provider) => {
    const { text, logo } = connectorOf(connection({ provider }));
    expect(text).not.toBe(other.text);
    expect(existsSync(join(PUBLIC, logo ?? 'none'))).toBe(true);
  });
});
