import { afterEach, describe, expect, it } from 'vitest';
import { ConnectorError, type PersonalProvider, type SourceRecord } from '../index.js';
import {
  githubProvider,
  googleCalendarProvider,
  jiraProvider,
  linearProvider,
  notionProvider,
  outlookCalendarProvider,
} from '../providers.js';
import { startFakeAccounts, type FakeAccounts, type FakeProvider } from '../testing.js';

let fake: FakeAccounts;
afterEach(() => fake.close());

const RETURN_URL = 'https://l.test/return';
const signal = () => AbortSignal.timeout(20_000);
const failure = (action: Promise<unknown>) =>
  action.then(
    () => 'it worked',
    (err: unknown) => (err instanceof ConnectorError ? err.reason : err),
  );
async function all(provider: PersonalProvider): Promise<SourceRecord[]> {
  const found: SourceRecord[] = [];
  for await (const record of provider.open(fake.app, 'lasting').records(signal())) {
    found.push(record);
  }
  return found;
}
const signInUrl = (provider: PersonalProvider) =>
  provider.signInUrl({
    clientId: fake.app.clientId,
    returnUrl: RETURN_URL,
    state: 's',
    // The S256 challenge of the verifier `verifier`.
    challenge: 'iMnq5o6zALKXGivsnlom_0F5_WYda32GHkxlV7mq7hQ',
  });

interface Case {
  at: FakeProvider;
  provider: () => PersonalProvider;
  /** Exactly what a person is asked to allow. */
  scope: string | null;
  /** The provider's answer for data. */
  data: FakeAccounts['data'];
  expected: Omit<SourceRecord, 'allowedPrincipals'>[];
  /** How it says that a token is no good. */
  unauthorized: unknown;
  /** How it says that the person may not see this. */
  forbidden?: unknown;
  refusal?: FakeAccounts['refusal'];
  extra?: Record<string, unknown>;
}

const GOOGLE_EVENTS = [
  { id: 'e1', summary: 'Demo', htmlLink: 'https://www.google.com/calendar/event?eid=1' },
  { id: 'e2', summary: 'Doctor', visibility: 'private' },
  { id: 'e3', summary: 'Not going', attendees: [{ self: true, responseStatus: 'declined' }] },
  { id: 'e4', status: 'cancelled' },
  { id: 'e6', summary: 'Home', eventType: 'workingLocation' },
  { id: 'e7', summary: 'Focus time', eventType: 'focusTime' },
  { id: 'e5', htmlLink: 'https://evil.example.test/' },
];
const OUTLOOK_EVENTS = [
  { id: 'AAA=', subject: 'Demo', webLink: 'https://outlook.office365.com/owa/?itemid=1' },
  { id: 'BBB=', subject: 'Doctor', sensitivity: 'private' },
  { id: 'CCC=', subject: 'Not going', responseStatus: { response: 'declined' } },
  { id: 'DDD=', subject: 'Called off', isCancelled: true },
];
const issue = (n: number, title: string, path: string) => ({
  id: n,
  title,
  html_url: `https://github.com/acme/app/${path}/${n}`,
});
const jiraSites = [
  { id: 'site-1', name: 'a', url: 'https://acme.atlassian.net', scopes: ['read:jira-work'] },
  { id: 'site-2', name: 'b', url: 'https://acme-two.atlassian.net', scopes: ['read:jira-work'] },
  { id: 'wiki', name: 'c', url: 'https://acme.atlassian.net', scopes: ['read:confluence'] },
];

const CASES: [string, Case][] = [
  [
    'Google Calendar',
    {
      at: 'google',
      provider: googleCalendarProvider,
      scope: 'https://www.googleapis.com/auth/calendar.events.readonly',
      data: () => ({ items: GOOGLE_EVENTS }),
      expected: [
        {
          kind: 'meeting',
          id: 'e1',
          title: 'Demo',
          url: 'https://www.google.com/calendar/event?eid=1',
        },
        { kind: 'meeting', id: 'e5', title: 'Untitled', url: undefined },
      ],
      unauthorized: { error: { code: 401, message: 'Invalid Credentials' } },
    },
  ],
  [
    'Outlook Calendar',
    {
      at: 'microsoft',
      provider: outlookCalendarProvider,
      scope: 'offline_access Calendars.ReadBasic',
      extra: { scope: 'Calendars.ReadBasic' },
      data: () => ({ value: OUTLOOK_EVENTS }),
      expected: [
        {
          kind: 'meeting',
          id: 'AAA=',
          title: 'Demo',
          url: 'https://outlook.office365.com/owa/?itemid=1',
        },
      ],
      unauthorized: { error: { code: 'InvalidAuthenticationToken', message: 'x' } },
    },
  ],
  [
    'Jira',
    {
      at: 'jira',
      provider: jiraProvider,
      scope: 'read:jira-work offline_access',
      extra: { scope: 'read:jira-work' },
      data: (_account, { pathname }) =>
        pathname.endsWith('/accessible-resources')
          ? jiraSites
          : { issues: [{ id: '10', key: 'APP-1', fields: { summary: 'Fix it' } }] },
      expected: [
        {
          kind: 'ticket',
          id: 'site-1:10',
          title: 'APP-1 Fix it',
          url: 'https://acme.atlassian.net/browse/APP-1',
        },
        {
          kind: 'ticket',
          id: 'site-2:10',
          title: 'APP-1 Fix it',
          url: 'https://acme-two.atlassian.net/browse/APP-1',
        },
      ],
      unauthorized: { code: 401, message: 'Unauthorized' },
      refusal: { status: 403, body: { error: 'invalid_grant' } },
    },
  ],
  [
    'Notion',
    {
      at: 'notion',
      provider: notionProvider,
      scope: null,
      data: () => ({
        object: 'list',
        next_cursor: null,
        results: [
          {
            object: 'page',
            id: '1b2c3d4e-0000-4000-8000-000000000001',
            url: 'https://www.notion.so/Plan-1',
            properties: {
              Tags: { type: 'multi_select', multi_select: [] },
              Name: { type: 'title', title: [{ plain_text: 'Launch ' }, { plain_text: 'plan' }] },
            },
          },
        ],
      }),
      expected: [
        {
          kind: 'doc',
          id: '1b2c3d4e-0000-4000-8000-000000000001',
          title: 'Launch plan',
          url: 'https://www.notion.so/Plan-1',
        },
      ],
      unauthorized: { object: 'error', status: 401, code: 'unauthorized', message: 'x' },
      forbidden: { object: 'error', status: 403, code: 'restricted_resource', message: 'x' },
      refusal: { status: 400, body: { object: 'error', status: 400, code: 'invalid_grant' } },
    },
  ],
  [
    'GitHub',
    {
      at: 'github',
      provider: githubProvider,
      scope: 'offline_access',
      extra: { scope: '' },
      data: (_account, { searchParams }) => ({
        total_count: 1,
        items: searchParams.get('q')?.startsWith('is:issue')
          ? [issue(1, 'A bug', 'issues')]
          : [issue(2, 'A fix', 'pull')],
      }),
      expected: [
        {
          kind: 'ticket',
          id: '1',
          title: 'A bug',
          url: 'https://github.com/acme/app/issues/1',
        },
        { kind: 'ticket', id: '2', title: 'A fix', url: 'https://github.com/acme/app/pull/2' },
      ],
      unauthorized: { message: 'Bad credentials' },
      refusal: { status: 200, body: { error: 'bad_refresh_token' } },
    },
  ],
  [
    'Linear',
    {
      at: 'linear',
      provider: linearProvider,
      scope: 'read',
      extra: { scope: ['read'] },
      data: () => ({
        data: {
          issues: {
            nodes: [
              {
                id: 'aaaa-1',
                identifier: 'ENG-7',
                title: 'Ship it',
                url: 'https://linear.app/acme/issue/ENG-7',
              },
            ],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      }),
      expected: [
        {
          kind: 'ticket',
          id: 'aaaa-1',
          title: 'ENG-7 Ship it',
          url: 'https://linear.app/acme/issue/ENG-7',
        },
      ],
      unauthorized: { errors: [{ message: 'x', extensions: { code: 'AUTHENTICATION_ERROR' } }] },
    },
  ],
];

describe.each(CASES)('%s', (_name, one) => {
  const start = async () => {
    fake = await startFakeAccounts(one.at);
    fake.tokens.set('lasting', 'ada');
    fake.extra = one.extra ?? {};
    fake.data = one.data;
    fake.refusal = one.refusal ?? fake.refusal;
  };

  it('signs a person in with read access only, and keeps the lasting token', async () => {
    await start();
    const url = signInUrl(one.provider());
    expect(new URL(url).searchParams.get('scope')).toBe(one.scope);
    const { code } = fake.approve(url, 'ada', one.scope ?? '');
    const back = { code, verifier: 'verifier', returnUrl: RETURN_URL };
    const token = await one.provider().finish(fake.app, back, signal());
    expect(fake.tokens.get(token)).toBe('ada');
    await one.provider().open(fake.app, token).check(signal());
  });

  it('gives names and links of the person’s own things', async () => {
    await start();
    const expected = one.expected.map((record) => ({ ...record, allowedPrincipals: [] }));
    expect(await all(one.provider())).toEqual(expected);
  });

  it('keeps the new token when the old one is used up', async () => {
    await start();
    fake.renews = true;
    const kept: string[] = [];
    const open = one.provider().open(fake.app, 'lasting', async (next) => void kept.push(next));
    await open.check(signal());
    expect(kept).toHaveLength(1);
    expect(fake.tokens.has(kept[0] ?? '')).toBe(true);
  });

  it('tells an ended sign-in, a wrong app and refused access apart', async () => {
    await start();
    const check = () => failure(one.provider().open(fake.app, 'lasting').check(signal()));
    fake.fail = { status: 401, body: one.unauthorized };
    expect(await check()).toBe('key_refused');
    fake.fail = { status: 403, body: one.forbidden ?? {} };
    expect(await check()).toBe('missing_access');
    fake.fail = { status: 503, body: {} };
    expect(await check()).toBe('unavailable');
    fake.fail = undefined;
    fake.tokens.clear();
    expect(await check()).toBe('key_refused');
    const wrong = { ...fake.app, clientSecret: 'wrong' };
    const refused = one.provider().open(wrong, 'lasting').check(signal());
    expect(await failure(refused)).toBe('app_refused');
  });
});

describe('a limit at GitHub', () => {
  it.each([
    'API rate limit exceeded for user ID 1.',
    'You have exceeded a secondary rate limit. Please wait a few minutes before you try again.',
  ])('passes by itself, and is no missing permission: %s', async (message) => {
    fake = await startFakeAccounts('github');
    fake.tokens.set('lasting', 'ada');
    fake.fail = { status: 403, body: { message, documentation_url: 'https://docs.github.com/' } };
    expect(await failure(all(githubProvider()))).toBe('unavailable');
  });
});

describe('several Jira sites', () => {
  const start = async (closed: string[]) => {
    fake = await startFakeAccounts('jira');
    fake.tokens.set('lasting', 'ada');
    fake.data = (_account, { pathname }) =>
      pathname.endsWith('/accessible-resources')
        ? jiraSites
        : { issues: [{ id: '10', key: 'APP-1', fields: { summary: null } }] };
    fake.closed = (pathname) => closed.some((site) => pathname.includes(`/${site}/`));
  };

  it.each(['site-1', 'site-2'])(
    'reads the others when %s is closed to the person',
    async (site) => {
      await start([site]);
      await jiraProvider().open(fake.app, 'lasting').check(signal());
      const [record, ...more] = await all(jiraProvider());
      // An issue can come without its summary.
      expect(record).toMatchObject({ title: 'APP-1' });
      expect(record?.id).not.toContain(site);
      expect(more).toEqual([]);
    },
  );

  it('says that access is missing when every one is', async () => {
    await start(['site-1', 'site-2']);
    expect(await failure(all(jiraProvider()))).toBe('missing_access');
    const checked = jiraProvider().open(fake.app, 'lasting').check(signal());
    expect(await failure(checked)).toBe('missing_access');
  });
});

describe('what is asked for', () => {
  it('is only what involves the person, in each search at GitHub', async () => {
    fake = await startFakeAccounts('github');
    fake.tokens.set('lasting', 'ada');
    fake.data = () => ({ items: [] });
    await all(githubProvider());
    const asked = fake.requests.map((line) =>
      new URL(line.replace('GET ', ''), 'http://x.test').searchParams.get('q'),
    );
    expect(asked).toEqual([
      expect.stringMatching(/^is:issue involves:@me updated:>=\d{4}-\d\d-\d\d$/),
      expect.stringMatching(/^is:pull-request involves:@me updated:>=\d{4}-\d\d-\d\d$/),
    ]);
  });

  it('is only what is assigned to the person at Linear', async () => {
    fake = await startFakeAccounts('linear');
    fake.tokens.set('lasting', 'ada');
    let sent = '';
    fake.data = (_account, _url, search) => {
      sent = JSON.stringify(search);
      return { data: { issues: { nodes: [], pageInfo: { hasNextPage: false } } } };
    };
    await all(linearProvider());
    expect(sent).toContain('"isMe":{"eq":true}');
    expect(sent).not.toMatch(/mutation/i);
  });
});
