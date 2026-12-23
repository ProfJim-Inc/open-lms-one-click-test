import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';
import { buildApiDocument } from '../document.js';
import { printApiDocument } from '../print.js';

const written = (spy: { mock: { calls: unknown[][] } }): string =>
  spy.mock.calls.map(([chunk]) => String(chunk)).join('');

describe('printing the API document', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it('writes the document of the real app, and nothing else, to standard output', async () => {
    const out = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    await import('../main.js');

    const { document } = buildApiDocument(createApp().locals.routes as RouteInfo[]);
    expect(written(out)).toBe(`${JSON.stringify(document, null, 2)}\n`);
    expect(err).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(0);
  });

  it('fails, and says why on standard error, when a route cannot be described', () => {
    const out = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    printApiDocument([{ method: 'get', path: '/stray', access: 'public' }]);

    expect(written(err)).toBe(
      'get /stray: the route has no shapes, so it was not added by api.route\n',
    );
    expect(JSON.parse(written(out))).toMatchObject({ openapi: '3.1.0', paths: {} });
    expect(process.exitCode).toBe(1);
  });
});
