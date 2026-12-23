import { describe, expect, it, vi } from 'vitest';
import { canRead, type SourceDocument } from '../index.js';

const doc: SourceDocument = {
  id: '1',
  source: 'sharepoint',
  title: 'HR policy',
  content: '',
  allowedPrincipals: ['group:hr'],
  updatedAt: new Date(0),
};

describe('the index', () => {
  it('loads no provider, so an install with connectors off loads no catalog package', async () => {
    const loaded = vi.fn();
    const watched = [
      '../providers.js',
      '../catalog.js',
      '@corsair-dev/googledrive',
      '@corsair-dev/onedrive',
      '@corsair-dev/salesforce',
    ];
    for (const path of watched) {
      vi.doMock(path, () => {
        loaded(path);
        return {};
      });
    }
    vi.resetModules();

    const names = Object.keys(await import('../index.js'));

    watched.forEach((path) => vi.doUnmock(path));
    expect(names).toContain('ConnectorError');
    expect(names.filter((name) => name.endsWith('Provider'))).toEqual([]);
    expect(loaded).not.toHaveBeenCalled();
  });
});

describe('canRead', () => {
  it('allows a member of an allowed group', () => {
    expect(canRead(doc, ['user:a', 'group:hr'])).toBe(true);
  });
  it('denies everyone else', () => {
    expect(canRead(doc, ['user:a', 'group:sales'])).toBe(false);
  });
});
