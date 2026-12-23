import { startFakeAccounts, type FakeAccounts } from './testing-accounts.js';

export interface FakeRecord {
  id: string;
  owner: string | null;
  properties: Record<string, string | null>;
}
export interface FakeHubSpot extends FakeAccounts {
  /** Each account's user id. */
  users: Map<string, number>;
  owners: { id: string; userId: number | null }[];
  deals: FakeRecord[];
  companies: FakeRecord[];
  /** Every search it was sent. */
  searches: unknown[];
}

interface Search {
  filterGroups: { filters: { propertyName: string; operator: string; value: string }[] }[];
}

// Pages are kept small whatever is asked, so that every test goes through paging.
const PAGE = 2;

function ownersPage({ owners }: FakeHubSpot, { searchParams }: URL) {
  const start = Number(searchParams.get('after') ?? 0);
  const end = start + PAGE;
  const paging = end < owners.length ? { paging: { next: { after: String(end) } } } : {};
  return { results: owners.slice(start, end), ...paging };
}

/** What is asked of it is what it answers, so a search without an owner finds everyone's. */
function found(rows: FakeRecord[], { filterGroups }: Search) {
  const filters = filterGroups.flatMap((group) => group.filters);
  const own = filters.find(({ propertyName }) => propertyName === 'hubspot_owner_id');
  return { results: rows.filter(({ owner }) => !own || owner === own.value) };
}

function answer(fake: FakeHubSpot, url: URL, search: unknown): unknown {
  if (url.pathname.startsWith('/crm/owners/')) {
    return ownersPage(fake, url);
  }
  if (url.pathname.startsWith('/account-info/')) {
    return { portalId: 4242, uiDomain: 'app-eu1.hubspot.com' };
  }
  fake.searches.push(search);
  const rows = url.pathname.endsWith('/deals/search') ? fake.deals : fake.companies;
  return found(rows, search as Search);
}

/** A stand-in for HubSpot's sign-in and CRM. */
export async function startFakeHubSpot(): Promise<FakeHubSpot> {
  const fake: FakeHubSpot = Object.assign(await startFakeAccounts('hubspot'), {
    users: new Map<string, number>(),
    owners: [],
    deals: [],
    companies: [],
    searches: [],
  });
  fake.person = (account) => ({ active: true, user_id: fake.users.get(account) });
  fake.data = (_account, url, search) => answer(fake, url, search);
  return fake;
}

export const fakeDeal = (id: string, dealname: string | null, owner: string | null) => ({
  id,
  owner,
  properties: { dealname },
});
export const fakeCompany = (id: string, name: string, owner: string | null) => ({
  id,
  owner,
  properties: { name },
});
