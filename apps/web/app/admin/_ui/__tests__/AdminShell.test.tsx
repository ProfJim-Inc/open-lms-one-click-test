import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { AdminShell } from '../AdminShell';
import type { ShellData, ShellEntry } from '../shell-model';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

vi.mock('../logo-mark.svg', () => ({ default: { src: '/logo-mark.svg' } }));
vi.mock('../maker-ground.webp', () => ({ default: { src: '/maker-ground.webp' } }));

const entry = (key: string, label: string, path: string): ShellEntry => ({
  key,
  label,
  path,
  icon: 'home',
  summary: `${label} summary`,
});

const HOME = entry('overview', 'Home', '/admin');
const PEOPLE = entry('people', 'People', '/admin/people');
const COURSES = entry('courses', 'Courses', '/admin/courses');
const CONNECTORS = entry('connectors', 'Connectors', '/admin/settings/connectors');
const AUDIT = entry('audit', 'Audit log', '/admin/settings/audit-log');
const SETTINGS: ShellEntry = {
  ...entry('settings', 'Settings', CONNECTORS.path),
  tabs: [CONNECTORS, AUDIT],
};

const MANAGER: ShellData = {
  person: { name: 'Daniel Okafor', email: 'daniel.okafor@example.org', roles: ['Manager'] },
  groups: [{ key: 'administration', label: 'Administration', entries: [HOME, PEOPLE] }],
  signOutPath: null,
  initialLayout: 'rail',
};

const IT_ADMIN: ShellData = {
  person: { name: 'Asha Rao', email: 'asha.rao@example.org', roles: ['IT admin', 'Creator'] },
  groups: [
    {
      key: 'administration',
      label: 'Administration',
      entries: [HOME, PEOPLE, COURSES, SETTINGS],
    },
  ],
  signOutPath: null,
  initialLayout: 'rail',
};

function renderShell(data: ShellData, pathname = '/admin') {
  navigation.pathname = pathname;
  return renderInTheme(
    <AdminShell data={data}>
      <h1>Page</h1>
    </AdminShell>,
  );
}

const menu = () => screen.getByRole('navigation', { name: 'Admin' });
const linkNames = () =>
  within(menu())
    .getAllByRole('link')
    .map((link) => link.textContent);

async function openAccountMenu(name: RegExp) {
  await userEvent.click(screen.getByRole('button', { name }));
  return screen.getByRole('menu');
}

function clearCookies(): void {
  for (const cookie of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${cookie.split('=')[0]}=; path=/admin; max-age=0`;
  }
}

beforeEach(() => {
  resetNavigation();
  window.history.replaceState(null, '', '/admin');
});
afterEach(() => {
  cleanup();
  clearCookies();
});

describe('the menu', () => {
  it('lists exactly the entries it was given', () => {
    renderShell(MANAGER);
    expect(linkNames()).toEqual(['Home', 'People']);
  });

  it('links each entry to its page', () => {
    renderShell(MANAGER);
    const link = within(menu()).getByRole('link', { name: 'People' });
    expect(link.getAttribute('href')).toBe('/admin/people');
  });

  it('marks the open page as the current one', () => {
    renderShell(MANAGER, '/admin/people');
    const link = within(menu()).getByRole('link', { name: 'People' });
    expect(link.getAttribute('aria-current')).toBe('page');
  });

  it('marks only one entry as current', () => {
    renderShell(IT_ADMIN, '/admin/people');
    expect(menu().querySelectorAll('[aria-current="page"]').length).toBe(1);
  });

  it('marks Settings on each of its pages', () => {
    renderShell(IT_ADMIN, AUDIT.path);
    const current = menu().querySelectorAll('[aria-current="page"]');
    expect([...current].map((link) => link.textContent)).toEqual(['Settings']);
  });

  it('marks nothing on an address no entry owns', () => {
    renderShell(MANAGER, '/admin/roles');
    expect(menu().querySelectorAll('[aria-current="page"]').length).toBe(0);
  });
});

describe('the frame', () => {
  it('puts the page in the main landmark', () => {
    renderShell(MANAGER);
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Page' })).toBeTruthy();
  });

  it('starts with a skip link to the content', () => {
    renderShell(MANAGER);
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip.getAttribute('href')).toBe(`#${screen.getByRole('main').id}`);
  });

  it('links the logo to the admin home', () => {
    renderShell(MANAGER);
    const brand = screen.getByRole('link', { name: 'Admin home' });
    expect(brand.getAttribute('href')).toBe('/admin');
    expect(brand.querySelector('img')?.getAttribute('src')).toBe('/logo-mark.svg');
  });

  it('draws the logo in its teal tile', () => {
    renderShell(MANAGER);
    const logo = screen.getByRole('link', { name: 'Admin home' }).querySelector('img');
    const tile = getComputedStyle(logo?.parentElement as HTMLElement);
    expect([tile.width, tile.height, tile.borderTopWidth]).toEqual(['40px', '40px', '1px']);
    expect(tile.backgroundColor).not.toBe('');
  });

  it('paints the sketch ground behind the page', () => {
    renderShell(MANAGER);
    const shell = screen.getByRole('main').closest<HTMLElement>('[data-layout]');
    expect(shell?.getAttribute('data-ground')).toBe('pattern');
    expect(shell?.style.getPropertyValue('--maker-ground-image')).toBe('url("/maker-ground.webp")');
  });

  it('leaves focus alone when the shell first appears', () => {
    renderShell(MANAGER);
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to the content after going to another page', () => {
    const { rerender } = renderShell(MANAGER, '/admin');
    navigation.pathname = '/admin/people';
    rerender(
      <AdminShell data={MANAGER}>
        <h1>Page</h1>
      </AdminShell>,
    );
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('remembers the layout it settled on for the next visit', () => {
    renderShell(MANAGER);
    expect(document.cookie).toContain('lms_shell_layout=rail');
  });
});

describe('on a phone', () => {
  beforeEach(() => {
    // Every "at most this wide or tall" holds: the smallest phone there is.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['/admin', 'Home'],
    ['/admin/people/42', 'People'],
    [AUDIT.path, 'Settings'],
    ['/admin/nothing-here', 'Admin'],
  ])('the bar on %s says "%s"', (pathname, name) => {
    renderShell(IT_ADMIN, pathname);
    expect(within(screen.getByRole('banner')).getByText(name)).toBeTruthy();
  });

  it('the open menu says who is signed in and lets them sign out', async () => {
    renderShell({ ...MANAGER, signOutPath: '/auth/sign-out' });
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = within(screen.getByRole('dialog'));
    expect(drawer.getByText('Daniel Okafor')).toBeTruthy();
    const form = drawer.getByRole('button', { name: 'Sign out' }).closest('form');
    expect([form?.getAttribute('action'), form?.method]).toEqual(['/auth/sign-out', 'post']);
  });

  it('the open menu has no sign-out while sign-out is not wired', async () => {
    renderShell(MANAGER);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = within(screen.getByRole('dialog'));
    expect(drawer.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });
});

describe('the account menu', () => {
  it('names the signed-in person on its button', () => {
    renderShell(IT_ADMIN);
    expect(screen.getByRole('button', { name: /Asha Rao/ })).toBeTruthy();
  });

  it('shows the person, their email and their roles', async () => {
    renderShell(IT_ADMIN);
    await openAccountMenu(/Asha Rao/);
    expect(screen.getByText('asha.rao@example.org')).toBeTruthy();
    expect(screen.getByText('Roles: IT admin, Creator')).toBeTruthy();
  });

  it('leads to the learner area', async () => {
    renderShell(MANAGER);
    const list = await openAccountMenu(/Daniel Okafor/);
    fireEvent.click(within(list).getByRole('menuitem', { name: 'My learning' }));
    expect(navigation.push).toHaveBeenCalledWith('/');
  });

  it('has no sign-out item while sign-out is not wired', async () => {
    renderShell(MANAGER);
    const list = await openAccountMenu(/Daniel Okafor/);
    expect(within(list).queryByRole('menuitem', { name: 'Sign out' })).toBeNull();
  });

  it('posts to the sign-out path once there is one', async () => {
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'requestSubmit')
      .mockImplementation(() => undefined);
    renderShell({ ...MANAGER, signOutPath: '/auth/sign-out' });
    const list = await openAccountMenu(/Daniel Okafor/);
    fireEvent.click(within(list).getByRole('menuitem', { name: 'Sign out' }));
    const form = submit.mock.contexts[0] as HTMLFormElement;
    expect([form.getAttribute('action'), form.method]).toEqual(['/auth/sign-out', 'post']);
    submit.mockRestore();
  });

  it('shows no roles line for a person whose roles this build does not know', async () => {
    renderShell({ ...MANAGER, person: { ...MANAGER.person, roles: [] } });
    await openAccountMenu(/Daniel Okafor/);
    expect(screen.queryByText(/^Roles:/)).toBeNull();
  });
});
