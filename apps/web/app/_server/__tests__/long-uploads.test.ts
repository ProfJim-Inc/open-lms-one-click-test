// @vitest-environment node
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowLongUploads, UPLOAD_LIMIT_MS } from '../long-uploads';

const USUAL_MS = 150;
const COURSE = '33333333-3333-4333-8333-333333333301';

let server: Server;
const port = () => (server.address() as AddressInfo).port;

/** Starts a request and never sends the rest of its body. */
function stuckAt(path: string) {
  const seen = { ended: false };
  const headers = { 'content-length': '100' };
  const call = request({ host: '127.0.0.1', port: port(), path, method: 'PUT', headers });
  call.on('error', () => (seen.ended = true));
  call.write('x');
  return { seen, stop: () => call.destroy() };
}

beforeAll(() => allowLongUploads(USUAL_MS));
beforeEach(async () => {
  server = createServer((req, res) => {
    req.on('error', () => undefined);
    req.resume().on('end', () => res.end('ok'));
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

describe('how long a request may take to arrive', () => {
  it('is an hour on a server that was made with the usual limit', async () => {
    const usual = server.requestTimeout;
    await fetch(`http://127.0.0.1:${port()}`);
    expect(usual).toBeLessThan(UPLOAD_LIMIT_MS);
    expect(server.requestTimeout).toBe(UPLOAD_LIMIT_MS);
    // Slow headers are still cut off: only the body gets the time.
    expect(server.headersTimeout).toBeLessThanOrEqual(60_000);
  });

  it.each([
    ['a package', `/admin-api/courses/${COURSE}/package/scorm`],
    ['a part of a video', `/admin-api/video-uploads/${COURSE}/parts/2`],
  ])('is longer for %s, and stays what it was for anything else', async (_what, path) => {
    const upload = stuckAt(path);
    const other = stuckAt('/admin/courses');
    await vi.waitFor(() => expect(other.seen.ended).toBe(true));
    await new Promise((later) => setTimeout(later, USUAL_MS));
    expect(upload.seen.ended).toBe(false);
    upload.stop();
  });
});
