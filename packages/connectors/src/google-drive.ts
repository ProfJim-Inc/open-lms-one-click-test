import { googledrive } from '@corsair-dev/googledrive';
import { z } from 'zod';
import { catalogProvider, type CatalogSource } from './catalog.js';
import { linkAt, MAX_RECENT, parsed, recentSince } from './recent.js';
import { titleOf } from './title.js';
import { type PersonalProvider } from './types.js';

const PAGE_SIZE = 100;

const Files = z.object({
  nextPageToken: z.string().min(1).optional(),
  files: z.array(
    z.object({
      id: z.string().regex(/^[\w-]{1,200}$/),
      name: z.string(),
      webViewLink: z.string().optional(),
    }),
  ),
});

const records: CatalogSource['records'] = async function* (read) {
  const query = {
    q: `trashed = false and mimeType != 'application/vnd.google-apps.folder' and viewedByMeTime > '${recentSince()}'`,
    orderBy: 'viewedByMeTime desc',
    pageSize: PAGE_SIZE,
    fields: 'nextPageToken,files(id,name,webViewLink)',
  };
  let pageToken: string | undefined;
  let left = MAX_RECENT;
  do {
    const page = parsed(Files, await read('files.list', { ...query, pageToken }));
    for (const { id, name, webViewLink } of page.files.slice(0, left)) {
      yield { kind: 'doc', id, title: titleOf(name), url: linkAt(['google.com'], webViewLink) };
    }
    // Counted by page, so a provider that keeps sending empty pages cannot keep this going.
    left -= Math.max(page.files.length, 1);
    pageToken = page.nextPageToken;
  } while (pageToken && left > 0);
};

/** The files a person opened lately in their own Google Drive. */
export const googleDriveProvider = (): PersonalProvider =>
  catalogProvider({
    id: 'google_drive',
    name: 'Google Drive',
    package: googledrive({}),
    oauth: {
      // Names and links only: with this scope Google refuses to hand over what is in a file.
      scopes: ['https://www.googleapis.com/auth/drive.metadata.readonly'],
      revokeUrl: 'https://oauth2.googleapis.com/revoke',
    },
    records,
  });
