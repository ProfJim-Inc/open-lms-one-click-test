import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { googleDriveProvider } from '../google-drive.js';
import { ConnectorError, type SourceRecord } from '../index.js';
import { startFakeGoogle, type FakeGoogle } from '../testing.js';

let google: FakeGoogle;
beforeEach(async () => {
  google = await startFakeGoogle();
  google.tokens.set('lasting', 'ada');
});
afterEach(() => google.close());

const signal = () => AbortSignal.timeout(20_000);

async function all(token = 'lasting'): Promise<SourceRecord[]> {
  const found: SourceRecord[] = [];
  const connector = googleDriveProvider().open(google.app, token);
  for await (const record of connector.records(signal())) {
    found.push(record);
  }
  return found;
}
const reasonOf = (action: Promise<unknown>) =>
  action.then(
    () => 'it worked',
    (err: unknown) => (err instanceof ConnectorError ? err.reason : err),
  );
const files = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `f${i}`, name: `File ${i}` }));

describe('reading Google Drive', () => {
  it('stops at the 300 files opened last, however many there are', async () => {
    google.files.set('ada', files(400));
    const found = await all();
    expect(found).toHaveLength(300);
    expect(found.at(-1)?.id).toBe('f299');
  });

  it('asks for names and links of files opened lately, and leaves out folders and the bin', async () => {
    await all();
    const line = google.requests.find((r) => r.includes('/drive/v3/files')) ?? '';
    const query = new URL(line.replace('GET ', ''), 'http://x.test').searchParams;
    expect(query.get('fields')).toBe('nextPageToken,files(id,name,webViewLink)');
    expect(query.get('q')).toMatch(
      /^trashed = false and mimeType != '.*folder' and viewedByMeTime/,
    );
  });

  it('names no reader itself', async () => {
    google.files.set('ada', files(1));
    expect(await all()).toMatchObject([{ kind: 'doc', allowedPrincipals: [] }]);
  });

  it('tells a token that was taken back from an app that is refused', async () => {
    expect(await reasonOf(all('gone'))).toBe('key_refused');
    const wrong = { ...google.app, clientSecret: 'wrong' };
    const open = googleDriveProvider().open(wrong, 'lasting');
    expect(await reasonOf(open.check(signal()))).toBe('app_refused');
    google.fail = { status: 403 };
    expect(await reasonOf(all())).toBe('missing_access');
  });
});
