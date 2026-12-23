import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import type { CourseCard } from '../../_course/model';
import { defaultPictureOf } from '../../_cover/picture';
import { CoursesScreen } from '../CoursesScreen';
import type { ListState } from '../list-state';
import type { ListView } from '../load';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/courses',
}));

vi.mock('../../_cover/defaults', () => ({
  DEFAULT_PICTURES: ['/one.webp', '/two.webp', '/three.webp', '/four.webp', '/five.webp'],
}));

const OWN_PICTURE = 'https://images.example.org/price.webp';
const FIRST: ListState = {
  q: null,
  status: null,
  type: null,
  category: null,
  after: null,
  look: 'cards',
};
const PRICE: CourseCard = {
  id: '22222222-2222-4222-8222-222222222201',
  title: 'Handling price objections',
  kind: 'link',
  state: 'published',
  changed: '2 Nov 2026',
  thumbnailUrl: OWN_PICTURE,
};
const OLD: CourseCard = {
  ...PRICE,
  id: '22222222-2222-4222-8222-222222222202',
  title: 'Old induction',
  kind: null,
  state: 'no_content',
  thumbnailUrl: null,
};

type Courses = Extract<ListView, { kind: 'courses' }>;
const view = (changes: Partial<Courses> = {}): Courses => ({
  kind: 'courses',
  state: FIRST,
  courses: [PRICE, OLD],
  next: null,
  recovered: false,
  categories: [],
  sections: null,
  ...changes,
});
const show = (shown: ListView, refusedSearch = false) =>
  renderInTheme(<CoursesScreen view={shown} refusedSearch={refusedSearch} />);
const openFilters = () => userEvent.click(screen.getByRole('button', { name: 'Filters' }));
const grid = () => within(screen.getByRole('list', { name: 'Courses' }));

beforeEach(() => {
  Object.values(router).forEach((mock) => mock.mockReset());
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('the courses list', () => {
  it('shows each course as a card with its type and state', () => {
    show(view());
    const link = grid().getByRole('link', { name: /Handling price objections/ });
    expect(link.getAttribute('href')).toBe(`/admin/courses/${PRICE.id}`);
    expect(link.textContent).toContain('Web page Published');
    expect(grid().getByRole('link', { name: /Old induction/ }).textContent).toContain(
      'No content yet Draft',
    );
  });

  it('shows them as rows when asked, with the date each last changed', async () => {
    const { rerender } = show(view());
    await openFilters();
    await userEvent.click(screen.getByRole('tab', { name: 'List' }));
    expect(router.replace).toHaveBeenLastCalledWith('/admin/courses?view=list', { scroll: false });
    rerender(<CoursesScreen view={view({ state: { ...FIRST, look: 'list' } })} />);
    const row = within(screen.getByRole('row', { name: /Handling price objections/ }));
    expect(row.getByText('2 Nov 2026')).toBeTruthy();
    expect(row.getByRole('link').getAttribute('href')).toBe(`/admin/courses/${PRICE.id}`);
  });

  it('says on a card and in a row that learners do not see a draft', () => {
    const courses = [PRICE, { ...OLD, counts: { learners: 2, completed: 0 } }];
    const { rerender } = show(view({ courses }));
    expect(grid().getByRole('link', { name: /Old induction/ }).textContent).toMatch(
      /Draft\s*Not visible to 2\slearners$/,
    );
    rerender(<CoursesScreen view={view({ courses, state: { ...FIRST, look: 'list' } })} />);
    const row = within(screen.getByRole('row', { name: /Old induction/ }));
    expect(row.getByText('Not visible to 2 learners')).toBeTruthy();
    expect(screen.getByText('No content yet • Draft • Not visible to 2 learners')).toBeTruthy();
  });

  it('draws each card with its picture: the course’s own, else the default one of its name', () => {
    show(view());
    const pictureOn = (name: RegExp) =>
      grid().getByRole('link', { name }).querySelector('img')?.getAttribute('src');
    expect(pictureOn(/Handling price objections/)).toBe(OWN_PICTURE);
    expect(pictureOn(/Old induction/)).toBe(defaultPictureOf(OLD.title));
  });

  it('draws the same pictures in the rows', () => {
    show(view({ state: { ...FIRST, look: 'list' } }));
    const pictureIn = (name: RegExp) =>
      screen.getByRole('row', { name }).querySelector('img')?.getAttribute('src');
    expect(pictureIn(/Handling price objections/)).toBe(OWN_PICTURE);
    expect(pictureIn(/Old induction/)).toBe(defaultPictureOf(OLD.title));
  });

  it('offers a new course from the heading', async () => {
    show(view());
    expect(screen.getByRole('heading', { level: 1, name: 'Your courses' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'New course' }));
    expect(router.push).toHaveBeenCalledWith('/admin/courses/new');
  });

  it('says what to do when there are no courses yet', () => {
    show(view({ courses: [] }));
    expect(screen.getByText('No courses yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New course' })).toBeTruthy();
  });

  it('says nothing matches a search, and offers to clear it', () => {
    show(view({ courses: [], state: { ...FIRST, q: 'zzz' } }));
    expect(screen.getByText('No courses match')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Clear search and filters' }).getAttribute('href'),
    ).toBe('/admin/courses');
  });

  it('searches from the first page, without a history entry per letter', async () => {
    show(view({ state: { ...FIRST, after: 'c1' } }));
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search courses by title' }),
      'price{Enter}',
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenLastCalledWith('/admin/courses?q=price', { scroll: false });
  });

  it('filters by status and type', async () => {
    show(view());
    await openFilters();
    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(screen.getByRole('option', { name: 'Draft' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses?status=draft', { scroll: false });
    await userEvent.click(screen.getByRole('combobox', { name: 'Type' }));
    await userEvent.click(screen.getByRole('option', { name: 'Video' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses?status=draft&type=video', {
      scroll: false,
    });
  });

  it('calls a page a web page in the filter, as everywhere else', async () => {
    show(view());
    await openFilters();
    await userEvent.click(screen.getByRole('combobox', { name: 'Type' }));
    expect(screen.queryByRole('option', { name: 'Link' })).toBeNull();
    await userEvent.click(screen.getByRole('option', { name: 'Web page' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses?type=link', { scroll: false });
  });

  it('says how many filters are on while they are out of sight', () => {
    show(view({ state: { ...FIRST, status: 'draft', type: 'video' } }));
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeTruthy();
  });

  it('groups the courses by category, each with the way to the rest', () => {
    const sections = [
      { category: 'Sales', count: 9, courses: [PRICE] },
      { category: null, count: 1, courses: [OLD] },
    ];
    show(view({ categories: ['Sales'], sections }));
    const sales = within(screen.getByRole('region', { name: 'Sales' }));
    expect(sales.getByText('9 courses')).toBeTruthy();
    expect(sales.getByRole('link', { name: 'See all: Sales' }).getAttribute('href')).toBe(
      '/admin/courses?category=Sales',
    );
    const others = within(screen.getByRole('region', { name: 'Other courses' }));
    expect(others.getByText('1 course')).toBeTruthy();
    expect(others.queryByRole('link', { name: /See all/ })).toBeNull();
  });

  it('narrows to one category, and back to all', async () => {
    const { rerender } = show(view({ categories: ['Sales', 'all'] }));
    await userEvent.click(screen.getByRole('button', { name: 'all' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses?category=all', { scroll: false });
    const state = { ...FIRST, category: 'sales' };
    rerender(<CoursesScreen view={view({ categories: ['Sales', 'all'], state })} />);
    expect(screen.getByRole('button', { name: 'Sales', pressed: true })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses', { scroll: false });
  });

  it('goes back to all from the courses without a category', async () => {
    show(view({ state: { ...FIRST, category: '' }, categories: ['Sales'] }));
    const all = screen.getByRole('button', { name: 'All' });
    expect(all.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(all);
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses', { scroll: false });
  });

  it('pages on with the cursor, and says how many are on the page', async () => {
    show(view({ next: 'n1' }));
    expect(screen.getByText('2 courses on this page')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses?after=n1', { scroll: false });
  });

  it('offers the first page when it does not know the page before', async () => {
    show(view({ state: { ...FIRST, after: 'n9' } }));
    await userEvent.click(screen.getByRole('button', { name: 'First page' }));
    expect(router.push).toHaveBeenLastCalledWith('/admin/courses', { scroll: false });
  });

  it('says when a stale page or a refused search was replaced', () => {
    show(view({ recovered: true }), true);
    expect(screen.getByText(/no longer exists, so this is the first page/)).toBeTruthy();
    expect(screen.getByText(/That search is too long/)).toBeTruthy();
  });

  it('shows why there is no list, with a reference for a failure', () => {
    show({ kind: 'problem', state: FIRST, problem: { kind: 'error', requestId: 'req-1' } });
    expect(screen.getByText('Courses could not be shown')).toBeTruthy();
    expect(screen.getByText('req-1')).toBeTruthy();
  });

  it('empties the search box when a link clears the search', () => {
    const { rerender } = show(view({ state: { ...FIRST, q: 'price' } }));
    const box = screen.getByRole<HTMLInputElement>('searchbox', {
      name: 'Search courses by title',
    });
    expect(box.value).toBe('price');
    rerender(<CoursesScreen view={view()} />);
    expect(box.value).toBe('');
  });

  it('lists courses to a progress reader without a way to add or change one', () => {
    renderInTheme(
      <CoursesScreen
        area="progress"
        view={view({ courses: [{ ...PRICE, kind: null, changed: null }] })}
      />,
    );
    expect(screen.queryByRole('button', { name: 'New course' })).toBeNull();
    expect(grid().getByRole('link').getAttribute('href')).toBe(
      `/admin/analytics/${PRICE.id}?course=Handling+price+objections`,
    );
  });
});
