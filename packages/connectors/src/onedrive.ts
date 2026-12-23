import { onedrive } from '@corsair-dev/onedrive';
import { z } from 'zod';
import { catalogProvider, type CatalogSource, type Read } from './catalog.js';
import { linkAt, MAX_RECENT, parsed, recentSince } from './recent.js';
import { titleOf } from './title.js';
import { ConnectorError, type PersonalProvider } from './types.js';

const PAGE_SIZE = 200;
// 100,000 items. A larger drive fails: a later page can say that an earlier file was deleted, so
// what was read until then must not be shown as if it were everything.
const MAX_PAGES = 500;
const DOMAINS = ['sharepoint.com', 'onedrive.live.com', '1drv.ms'];

const Item = z.object({
  id: z.string().regex(/^[\w!.-]{1,200}$/),
  name: z.string().optional(),
  webUrl: z.string().optional(),
  lastModifiedDateTime: z.iso.datetime({ offset: true }).optional(),
  /** Only a file has it; folders and the drive itself do not. */
  file: z.unknown().optional(),
  deleted: z.unknown().optional(),
});
type Item = z.output<typeof Item>;
const Page = z.object({ value: z.array(Item), '@odata.nextLink': z.string().optional() });

// Microsoft writes it as `delta?token=...`, `delta(token=...)` or `delta(token='...')`.
function tokenIn(link: string): string {
  const url = URL.canParse(link) ? new URL(link) : undefined;
  const inPath = /\(token='?([^')]+)'?\)$/.exec(url?.pathname ?? '')?.[1];
  const token = url?.searchParams.get('token') ?? (inPath && decodeURIComponent(inPath));
  if (!token) {
    throw new ConnectorError('unavailable');
  }
  return token;
}

async function* items(read: Read): AsyncIterable<Item> {
  let input: Record<string, unknown> = {
    top: PAGE_SIZE,
    select: 'id,name,webUrl,lastModifiedDateTime,file,deleted',
  };
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer = parsed(Page, await read('drive.listChanges', input));
    yield* answer.value;
    const next = answer['@odata.nextLink'];
    if (!next) {
      return;
    }
    input = { token: tokenIn(next) };
  }
  throw new ConnectorError('unavailable');
}

const changedAt = ({ lastModifiedDateTime }: Item) => Date.parse(lastModifiedDateTime ?? '') || 0;

// Microsoft ended its list of recent files, so this goes through the names of all of them.
const records: CatalogSource['records'] = async function* (read) {
  const since = Date.parse(recentSince());
  const recent = new Map<string, Item>();
  for await (const item of items(read)) {
    // An item can come more than once. The last time is how it is now.
    recent.delete(item.id);
    if (item.file && !item.deleted && changedAt(item) > since) {
      recent.set(item.id, item);
    }
  }
  const latest = [...recent.values()].sort((a, b) => changedAt(b) - changedAt(a));
  for (const { id, name, webUrl } of latest.slice(0, MAX_RECENT)) {
    yield { kind: 'doc', id, title: titleOf(name), url: linkAt(DOMAINS, webUrl) };
  }
};

/** The files that changed lately in a person's own OneDrive. */
export const oneDriveProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'onedrive',
    name: 'OneDrive',
    package: onedrive({}),
    // Microsoft has no scope for names alone. This one reads the person's own files.
    oauth: { scopes: ['offline_access', 'Files.Read'], unnamedScopes: ['offline_access'] },
    records,
  });
