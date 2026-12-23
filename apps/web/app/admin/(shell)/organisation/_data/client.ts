import type { Answer } from './answer';

export type DataQuery = Readonly<Record<string, string>>;

const DATA_PATH = '/admin/organisation/data';
const NO_ANSWER = { ok: false, problem: 'network', requestId: null } as const;

/** Asks the web server for one read. An aborted call answers like a lost one: drop it. */
export async function askData<T>(query: DataQuery, signal?: AbortSignal): Promise<Answer<T>> {
  try {
    const response = await fetch(`${DATA_PATH}?${new URLSearchParams(query)}`, { signal });
    return response.ok ? ((await response.json()) as Answer<T>) : NO_ANSWER;
  } catch {
    return NO_ANSWER;
  }
}
