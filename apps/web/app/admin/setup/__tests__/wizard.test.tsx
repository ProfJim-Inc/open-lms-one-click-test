import type { Permission, Setup } from '@open-lms/contracts';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { freshLocalStorage } from '../../../../test/local-storage';
import { personWith } from '../../../../test/me';
import { renderInTheme } from '../../../../test/render';
import { saveSetup } from '../actions';
import { setupOpenedCookie } from '../first-visit';
import { SetupWizard } from '../SetupWizard';

const tap = vi.hoisted(() => ({ ms: 0 }));
vi.mock('../../_ui/double-tap', () => ({
  get DOUBLE_TAP_MS() {
    return tap.ms;
  },
}));
vi.mock('../actions', () => ({ saveSetup: vi.fn() }));
// Next makes native history changes visible to useSearchParams, including browser Back.
const subscribe = (tell: () => void) => {
  window.addEventListener('popstate', tell);
  return () => window.removeEventListener('popstate', tell);
};
vi.mock('next/navigation', () => ({
  useSearchParams: () =>
    new URLSearchParams(useSyncExternalStore(subscribe, () => location.search)),
}));

const me = personWith('it_admin');
const fresh: Setup = { name: 'School', version: 0, completedAt: null, choices: null };
const saved = {
  name: 'West School',
  version: 8,
  completedAt: '2026-12-22T10:00:00Z',
  choices: { signIn: 'password', people: 'csv', content: 'empty' },
} as const;
const heading = () => screen.getByRole('heading', { level: 1 });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Organisation name' });
const back = () => screen.getByRole('link', { name: 'Back' }).getAttribute('href');
const next = () => fireEvent.click(button('Continue'));
const finish = () => fireEvent.click(button('Finish setup'));
const typeName = (value: string) => fireEvent.change(field(), { target: { value } });

function open(step = '', initial: Setup = fresh, user = me) {
  history.replaceState(null, '', '/admin/setup' + (step && '?step=' + step));
  return renderInTheme(
    <SetupWizard
      initial={initial}
      organisationId={user.organisationId}
      permissions={user.permissions}
      brand={{ name: 'Open LMS', picture: null }}
    />,
  );
}

beforeEach(() => {
  freshLocalStorage();
  tap.ms = 0;
  vi.mocked(saveSetup).mockReset().mockResolvedValue({ kind: 'saved', setup: saved });
  const push = history.pushState.bind(history);
  vi.spyOn(history, 'pushState').mockImplementation((...args) => {
    push(...args);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it.each(['', 'sign-in', 'other', 'brand', 'ready', 'ready&step=content'])(
  'starts at sign-in for "%s" without saved choices and leaves initial focus alone',
  (step) => {
    open(step);
    expect(heading().textContent).toBe('How should people sign in?');
    expect(heading()).not.toBe(document.activeElement);
    expect(back()).toBe('/admin');
    expect(screen.getByRole('list', { name: 'Step 1 of 4' })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: heading().textContent ?? '' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual([
      'company',
      'google',
      'password',
    ]);
    expect(radio('Company sign-in').checked).toBe(true);
    expect(radio('Email and password')).toBeTruthy();
    expect(screen.queryByText(/Email code/i)).toBeNull();
  },
);

it('counts opening setup directly as the first visit, so Home does not bring the person back', () => {
  open();
  expect(document.cookie).toContain(`${setupOpenedCookie(me.organisationId)}=1`);
});

it('does not invent choices for organisations upgraded with only a completion date', () => {
  open('ready', { ...saved, choices: null });
  expect(heading().textContent).toBe('How should people sign in?');
});

it('asks for the organisation name without promising a Brand page', () => {
  open('name');
  expect(heading().textContent).toBe('Name your organisation');
  expect(screen.getByText(/up to 80 characters/i)).toBeTruthy();
  expect(screen.queryByText(/brand|logo|colou?rs/i)).toBeNull();
});

it('offers PDFs by link and videos and course packages by upload', () => {
  open('content');
  expect(screen.getByRole('radio', { description: /PDF/i })).toBe(radio('Bring what you have'));
  expect(screen.getByRole('radio', { description: /video.*SCORM.*cmi5 \(xAPI\)/i })).toBe(
    radio('Upload files'),
  );
});

it('moves by keyboard, keeps the chosen answers and sends just the original version at Finish', async () => {
  open('sign-in', saved);
  expect(radio('Email and password').checked).toBe(true);
  radio('Email and password').focus();
  await userEvent.keyboard('{ArrowLeft}');
  expect(radio('Google').checked).toBe(true);
  next();
  expect(location.search).toBe('?step=name');
  expect(heading()).toBe(document.activeElement);
  expect(back()).toBe('/admin/setup?step=sign-in');
  expect(field().value).toBe('West School');
  expect(screen.queryByLabelText(/logo|colou?r/i)).toBeNull();
  typeName('New School');
  next();
  expect(location.search).toBe('?step=people');
  expect(back()).toBe('/admin/setup?step=name');
  expect(
    screen.getByRole('list', { name: 'Step 3 of 4' }).querySelector('[aria-current="step"]')
      ?.textContent,
  ).toContain('People');
  expect(radio('Upload a CSV').checked).toBe(true);
  fireEvent.click(radio('Link on first sign-in'));
  next();
  expect(location.search).toBe('?step=content');
  expect(back()).toBe('/admin/setup?step=people');
  expect(radio('Start empty').checked).toBe(true);
  // The photos say nothing the words do not, so a screen reader passes over them.
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByText(/does not connect/i)).toBeTruthy();
  fireEvent.click(radio('Upload files'));
  expect(saveSetup).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(location.search).toBe('?step=ready'));
  expect(saveSetup).toHaveBeenCalledWith(me.organisationId, {
    name: 'New School',
    version: 8,
    choices: { signIn: 'google', people: 'first-sign-in', content: 'upload' },
  });
  expect(heading()).toBe(document.activeElement);
  expect(heading().textContent).toBe('Setup saved for West School');
  expect(sessionStorage.length).toBe(0);
});

it('restores only a draft in this tab for the same organisation and saved version', () => {
  open('name', saved);
  typeName('Draft');
  next();
  fireEvent.click(radio('Sync from HR'));
  cleanup();
  open('name', saved, { ...me, organisationId: 'another' });
  expect(field().value).toBe('West School');
  cleanup();
  open('name', { ...saved, version: 9, name: 'Latest' });
  expect(field().value).toBe('Latest');
  cleanup();
  open('name', saved);
  expect(field().value).toBe('Draft');
  next();
  expect(radio('Sync from HR').checked).toBe(true);
  expect(window.sessionStorage.length).toBe(1);
});

it.each([
  '{',
  'null',
  JSON.stringify({ name: 'wrong', choices: { ...saved.choices, signIn: 'code' } }),
])('ignores an unreadable or obsolete draft (%s)', (value) => {
  open('name', saved);
  typeName('A');
  cleanup();
  sessionStorage.setItem(sessionStorage.key(0)!, value);
  open('name', saved);
  expect(field().value).toBe('West School');
});

it('keeps edits across steps even when tab storage is blocked', async () => {
  for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error('blocked');
    });
  }
  open('name');
  typeName('Other');
  next();
  next();
  finish();
  await screen.findByText('Setup saved for West School');
  expect(saveSetup).toHaveBeenCalledWith(me.organisationId, {
    name: 'Other',
    version: 0,
    choices: { signIn: 'company', people: 'sync', content: 'bring' },
  });
});

it.each(['', '   ', 'a'.repeat(81), 'School\t'])(
  'announces an invalid name (%j) beside its field',
  (value) => {
    open('name');
    typeName(value);
    next();
    expect(location.search).toBe('?step=name');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toMatch(/name/i);
    expect(document.activeElement).toBe(field());
    typeName('Fixed');
    expect(screen.queryByRole('alert')).toBeNull();
    next();
    expect(location.search).toBe('?step=people');
  },
);

it('returns to the name step from a direct visit to Finish with an empty name', () => {
  open('content', { ...fresh, name: '' });
  finish();
  expect(location.search).toBe('?step=name');
  expect(screen.getByRole('alert').textContent).toMatch(/name/i);
  expect(saveSetup).not.toHaveBeenCalled();
});

it('returns to the name and keeps the other answers when the API refuses the name', async () => {
  vi.mocked(saveSetup).mockResolvedValue({ kind: 'name' });
  open('content');
  fireEvent.click(radio('Start empty'));
  finish();
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(location.search).toBe('?step=name');
  typeName('Fixed');
  next();
  next();
  expect(radio('Start empty').checked).toBe(true);
});

it('does not send twice or allow changes while a save is pending', async () => {
  vi.mocked(saveSetup).mockReturnValue(new Promise(() => undefined));
  open('content');
  const submit = button('Finish setup');
  finish();
  expect(submit.disabled).toBe(true);
  expect(radio('Start empty').disabled).toBe(true);
  fireEvent.submit(submit.form!);
  expect(saveSetup).toHaveBeenCalledOnce();
  expect(location.search).toBe('?step=content');
});

it('keeps the draft on conflict, explains replacement and offers a fresh read', async () => {
  vi.mocked(saveSetup).mockResolvedValue({ kind: 'conflict' });
  open('content');
  fireEvent.click(radio('Upload files'));
  finish();
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/setup has changed/i);
  expect(alert.textContent).toMatch(/replace/i);
  expect(screen.getByRole('link', { name: 'Load latest setup' }).getAttribute('href')).toBe(
    '/admin/setup?step=sign-in',
  );
  expect(radio('Upload files').checked).toBe(true);
  expect(location.search).toBe('?step=content');
  cleanup();
  open('content');
  expect(radio('Upload files').checked).toBe(true);
  cleanup();
  open('content', saved);
  expect(radio('Start empty').checked).toBe(true);
});

it.each(['failed', 'refused', 'throw'] as const)(
  'preserves answers and allows a retry after %s',
  async (kind) => {
    if (kind === 'throw') {
      vi.mocked(saveSetup).mockRejectedValueOnce(new Error('private failure'));
    } else {
      vi.mocked(saveSetup).mockResolvedValueOnce({ kind });
    }
    open('content');
    fireEvent.click(radio('Upload files'));
    finish();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/try again/i);
    expect(alert.textContent).not.toContain('private failure');
    expect(radio('Upload files').checked).toBe(true);
    await act(async () => {
      finish();
    });
    expect(saveSetup).toHaveBeenCalledTimes(2);
    expect(saveSetup).toHaveBeenLastCalledWith(...vi.mocked(saveSetup).mock.calls[0]!);
    expect(location.search).toBe('?step=ready');
  },
);

it('shows only saved choices on Ready and links to real actions for those choices', () => {
  open('name', saved);
  typeName('Unsaved');
  cleanup();
  open('ready', saved);
  expect(heading().textContent).toBe('Setup saved for West School');
  expect(screen.getByText(/email and password/i)).toBeTruthy();
  expect(screen.getByText(/choose Import CSV.*example file/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Import CSV' }).getAttribute('href')).toBe(
    '/admin/people/import',
  );
  expect(screen.queryByText(/logo|colou?rs|look like your organisation/i)).toBeNull();
  expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
    '/admin/settings/sign-in',
    '/admin/people/import',
    '/admin/courses/new',
    '/admin',
    '/admin/setup?step=content',
  ]);
});

it('offers people with read access a review link without telling them to choose Import CSV', () => {
  open('ready', saved, { ...me, permissions: ['platform.manage', 'people.read'] });
  expect(screen.queryByText(/Import CSV/i)).toBeNull();
  expect(screen.getByText(/ask.*import.*CSV/i)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Review people' }).getAttribute('href')).toBe(
    '/admin/people',
  );
});

it.each<{ permissions: Permission[] }>([
  { permissions: ['platform.manage'] },
  { permissions: ['platform.manage', 'people.manage'] },
])('offers no People links without people.read ($permissions)', ({ permissions }) => {
  open('ready', saved, { ...me, permissions });
  expect(screen.queryByText(/Import CSV/i)).toBeNull();
  expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
    '/admin',
    '/admin/setup?step=content',
  ]);
});

it('explains company sign-in and directory sync, with links to review people and add linked content', () => {
  open('ready', { ...saved, choices: { signIn: 'company', people: 'sync', content: 'bring' } });
  expect(screen.getByText(/company sign-in in Keycloak/)).toBeTruthy();
  expect(screen.getByText(/create a.*token.*SCIM address/i)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Review people' }).getAttribute('href')).toBe(
    '/admin/people',
  );
  expect(screen.getByRole('link', { name: 'Add a course from a link' }).getAttribute('href')).toBe(
    '/admin/courses/new',
  );
});

it('gives accurate next steps for Google, first sign-in and file uploads', () => {
  open('ready', {
    ...saved,
    choices: { signIn: 'google', people: 'first-sign-in', content: 'upload' },
  });
  expect(screen.getByText(/Google Workspace/)).toBeTruthy();
  expect(screen.getByText(/add each person first/i)).toBeTruthy();
  expect(screen.getByText(/video.*course.*storage.*SCORM.*cmi5.*content host/i)).toBeTruthy();
  expect(screen.queryByText(/uploads are unavailable/i)).toBeNull();
  expect(screen.getByRole('link', { name: 'Add a person' }).getAttribute('href')).toBe(
    '/admin/people/new',
  );
  expect(screen.getByRole('link', { name: 'Create a course' }).getAttribute('href')).toBe(
    '/admin/courses/new',
  );
});

it.each([{ kind: 'saved', setup: saved }, { kind: 'name' }] as const)(
  'does not navigate away from Home when a late save returns %j',
  async (result) => {
    const pending = Promise.withResolvers<typeof result>();
    vi.mocked(saveSetup).mockReturnValue(pending.promise);
    const { unmount } = open('content');
    finish();
    unmount();
    history.replaceState(null, '', '/admin');
    await act(async () => pending.resolve(result));
    expect(location.pathname).toBe('/admin');
  },
);

it('does not let the second half of a double tap on Continue finish setup', async () => {
  tap.ms = 60_000;
  open('people');
  next();
  await act(async () => {
    finish();
  });
  expect(saveSetup).not.toHaveBeenCalled();
  expect(location.search).toBe('?step=content');
});
