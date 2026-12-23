import { startFakeAccounts, type FakeAccounts } from './testing-accounts.js';

export interface FakeFile {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface FakeGoogle extends FakeAccounts {
  /** Each account's files, latest first. */
  files: Map<string, FakeFile[]>;
}

// Pages are kept small whatever is asked, so that every test goes through paging.
const PAGE = 2;

/** A stand-in for Google's sign-in and Drive. */
export async function startFakeGoogle(): Promise<FakeGoogle> {
  const files: FakeGoogle['files'] = new Map();
  const data: FakeAccounts['data'] = (account, { searchParams }) => {
    const own = files.get(account) ?? [];
    const start = Number(searchParams.get('pageToken') ?? 0);
    const end = start + PAGE;
    const next = end < own.length ? { nextPageToken: String(end) } : {};
    return { files: own.slice(start, end), ...next };
  };
  return Object.assign(await startFakeAccounts('google'), { files, data });
}
