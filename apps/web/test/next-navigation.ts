import { vi } from 'vitest';

/** A stand-in for `next/navigation`, steered from a test. */
export const navigation = {
  pathname: '/admin',
  /** The query string of the address. */
  search: '',
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  // The real redirect throws too: nothing after it is drawn.
  redirect: vi.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  }),
};

export const navigationMock = {
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
  useRouter: () => navigation,
  notFound: () => navigation.notFound(),
  redirect: (to: string) => navigation.redirect(to),
};

export function resetNavigation(pathname = '/admin'): void {
  navigation.pathname = pathname;
  navigation.search = '';
  navigation.push.mockClear();
  navigation.replace.mockClear();
  navigation.refresh.mockClear();
  navigation.notFound.mockClear();
  navigation.redirect.mockClear();
}
