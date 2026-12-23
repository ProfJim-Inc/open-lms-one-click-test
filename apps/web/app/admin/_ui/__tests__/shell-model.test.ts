import { afterEach, describe, expect, it } from 'vitest';
import { activeKeyFor, rememberChoice, type ShellEntry } from '../shell-model';

const entry = (key: string, path: string): ShellEntry => ({
  key,
  path,
  label: key,
  icon: 'home',
  summary: '',
});

const ENTRIES = [
  entry('overview', '/admin'),
  entry('people', '/admin/people'),
  {
    ...entry('settings', '/admin/settings/connectors'),
    tabs: [
      entry('connectors', '/admin/settings/connectors'),
      entry('audit', '/admin/settings/audit-log'),
    ],
  },
];

function clearCookies(): void {
  for (const cookie of document.cookie.split('; ').filter(Boolean)) {
    const name = cookie.split('=')[0];
    document.cookie = `${name}=; path=/admin; max-age=0`;
  }
}

describe('activeKeyFor', () => {
  it('marks the overview on the admin home', () => {
    expect(activeKeyFor('/admin', ENTRIES)).toBe('overview');
  });

  it('marks a section on its own address', () => {
    expect(activeKeyFor('/admin/people', ENTRIES)).toBe('people');
  });

  it('marks a section on a page inside it', () => {
    expect(activeKeyFor('/admin/people/42/edit', ENTRIES)).toBe('people');
  });

  it.each([
    '/admin/settings/connectors',
    '/admin/settings/audit-log',
    '/admin/settings/audit-log/7',
  ])('marks the settings item on %s', (pathname) => {
    expect(activeKeyFor(pathname, ENTRIES)).toBe('settings');
  });

  it('marks nothing on an address no entry owns', () => {
    expect(activeKeyFor('/admin/nothing-here', ENTRIES)).toBeUndefined();
  });

  it('does not match a section by a shared prefix', () => {
    expect(activeKeyFor('/admin/people-archive', ENTRIES)).toBeUndefined();
  });
});

describe('rememberChoice', () => {
  afterEach(clearCookies);

  it('stores the choice in a cookie', () => {
    window.history.replaceState(null, '', '/admin');
    rememberChoice('lms_shell_layout', 'phone');
    expect(document.cookie).toContain('lms_shell_layout=phone');
  });
});
