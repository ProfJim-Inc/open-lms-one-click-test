import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import LearnerLayout from '../../layout';
import {
  learnerNotFoundPage,
  learnerPage,
  learnerTitle,
  type LearnerPageContext,
} from '../learner-page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const SECRET = 'the page body';
const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const REFUSALS: [string, MeResult, string][] = [
  ['when signed out', { kind: 'signed_out' }, 'You are signed out'],
  ['when not registered', { kind: 'not_registered' }, 'You are not on the list yet'],
  [
    'before the email is confirmed',
    { kind: 'email_not_verified' },
    'Confirm your email address first',
  ],
  ['when the account is turned off', { kind: 'deactivated' }, 'Your account is turned off'],
  [
    'when the sign-in server is down',
    { kind: 'unavailable', reason: 'auth' },
    'The sign-in server is not answering',
  ],
  [
    'when the API cannot be reached',
    { kind: 'unavailable', reason: 'network' },
    'We could not reach the server',
  ],
  ['when the API refuses', { kind: 'forbidden' }, 'Something went wrong'],
  ['after an unexpected answer', { kind: 'error', requestId: 'req-9' }, 'Something went wrong'],
];

async function open(render = vi.fn((_: LearnerPageContext) => <h1>{SECRET}</h1>)) {
  renderInTheme(await learnerPage(render)({}));
  return render;
}

beforeEach(() => {
  resetNavigation('/');
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('a learner page', () => {
  it('is drawn for a signed-in person with no role at all', async () => {
    answer(signedInAs());
    await open();
    expect(heading()).toBe(SECRET);
  });

  it('asks the API who is signed in before drawing', async () => {
    answer(signedInAs());
    await open();
    expect(loadMe).toHaveBeenCalledTimes(1);
  });

  it('is handed the person and the name to greet them by', async () => {
    answer(signedInAs('manager'));
    const render = await open();
    expect(render.mock.calls[0]?.[0]).toMatchObject({
      name: 'Someone Example',
      me: { email: 'someone@example.org' },
    });
  });

  it('is handed its own props, such as the address parts', async () => {
    answer(signedInAs());
    const render = vi.fn((_: LearnerPageContext, props: { id: string }) => <h1>{props.id}</h1>);
    renderInTheme(await learnerPage(render)({ id: 'abc' }));
    expect(heading()).toBe('abc');
  });

  it.each(REFUSALS)('is never drawn %s', async (_name, result, title) => {
    answer(result);
    const render = await open();
    expect(heading()).toBe(title);
    expect(render).not.toHaveBeenCalled();
  });

  it('shows the request id of an unexpected answer', async () => {
    answer({ kind: 'error', requestId: 'req-9' });
    await open();
    expect(screen.getByText('req-9')).toBeTruthy();
  });

  it('asks for the whole frame again when it finds a state, so an old frame does not stay', async () => {
    answer({ kind: 'signed_out' });
    await open();
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('an address nothing lives at', () => {
  it('says "not found" to a signed-in person', async () => {
    answer(signedInAs());
    renderInTheme(await learnerNotFoundPage()({}));
    expect(heading()).toBe('This page does not exist');
  });

  it('does not tell a signed-out person whether the page exists', async () => {
    answer({ kind: 'signed_out' });
    renderInTheme(await learnerNotFoundPage()({}));
    expect(heading()).toBe('You are signed out');
  });
});

describe('the browser-tab title', () => {
  it('names the page for a signed-in person', async () => {
    answer(signedInAs());
    expect(await learnerTitle('My courses')({})).toEqual({ title: 'My courses · Open LMS' });
  });

  it('can be worked out from the page props', async () => {
    answer(signedInAs());
    const title = learnerTitle(async (props: { name: string }) => props.name);
    expect(await title({ name: 'Fire safety' })).toEqual({ title: 'Fire safety · Open LMS' });
  });

  it('names nothing of the page for a signed-out person', async () => {
    answer({ kind: 'signed_out' });
    const name = vi.fn(async () => 'Fire safety');
    expect(await learnerTitle(name)({})).toEqual({ title: 'You are signed out · Open LMS' });
    expect(name).not.toHaveBeenCalled();
  });

  it('says "not found" for an address nothing lives at', async () => {
    answer(signedInAs());
    expect(await learnerTitle(null)({})).toEqual({ title: 'Page not found · Open LMS' });
  });
});

describe('the learner frame around the pages', () => {
  const page = <h1 data-testid="page">The page</h1>;

  it('is drawn with the page inside for a signed-in person', async () => {
    answer(signedInAs());
    renderInTheme(await LearnerLayout({ children: page }));
    expect(screen.getByRole('main').textContent).toContain('The page');
    expect(screen.getByRole('banner')).toBeTruthy();
  });

  // Signed out has a page of its own, see `layout.test.tsx`.
  const inFrame = REFUSALS.filter(([, { kind }]) => kind !== 'signed_out');

  it.each(inFrame)('draws the state and nothing of the page %s', async (_name, result, title) => {
    answer(result);
    renderInTheme(await LearnerLayout({ children: page }));
    expect(heading()).toBe(title);
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByLabelText(/open menu/)).toBeNull();
  });

  it.each(['local', 'school'] as const)(
    'offers the admin area to a person whose admin role waits for a code (%s sign-in)',
    async (adminNeedsCode) => {
      answer({ kind: 'ok', me: { ...personWith(), adminNeedsCode } });
      renderInTheme(await LearnerLayout({ children: page }));
      expect(screen.getByText('Admin area').getAttribute('href')).toBe('/admin');
    },
  );

  it('offers the admin area to a person with admin access only, and signing out to all', async () => {
    answer(signedInAs('manager'));
    renderInTheme(await LearnerLayout({ children: page }));
    expect(screen.getByText('Admin area').getAttribute('href')).toBe('/admin');
    expect(screen.getByText('Sign out')).toBeTruthy();
    cleanup();
    answer(signedInAs());
    renderInTheme(await LearnerLayout({ children: page }));
    expect(screen.getByText('Someone Example, open menu')).toBeTruthy();
    expect(screen.queryByText('Admin area')).toBeNull();
    expect(screen.getByText('Sign out')).toBeTruthy();
  });
});
