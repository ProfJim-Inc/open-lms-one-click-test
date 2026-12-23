import { expect, type Locator, type Page } from '@playwright/test';
import { CoursesPage, COURSES_PATH, REPORT_PATH } from './courses-page';

export const PATHS_PATH = `${COURSES_PATH}/paths`;
export const PATH_REPORTS_PATH = `${REPORT_PATH}/paths`;

/** Page object for the learning paths: the list, one path, and their report in Analytics. */
export class PathsPage {
  readonly courses: CoursesPage;

  constructor(private readonly page: Page) {
    this.courses = new CoursesPage(page);
  }

  open(address = PATHS_PATH): Promise<void> {
    return this.courses.open(address);
  }

  openPath(id: string): Promise<void> {
    return this.open(`${PATHS_PATH}/${id}`);
  }

  get cards(): Locator {
    return this.courses.main.getByRole('list', { name: 'Learning paths' }).getByRole('link');
  }

  get search(): Locator {
    return this.courses.main.getByRole('searchbox', { name: 'Search learning paths by name' });
  }

  /** The way to the paths, above Courses and above Analytics. */
  get tab(): Locator {
    return this.courses.main.getByRole('tab', { name: 'Learning paths', exact: true });
  }

  get details(): Locator {
    return this.courses.main.getByRole('group', { name: 'Learning path details' });
  }

  /** The path's picture across the top of its details. */
  get cover(): Locator {
    return this.details.locator('img').first();
  }

  /** The same picture, small beside the name, where the page has no room for the big one. */
  get thumb(): Locator {
    return this.details.locator('img').nth(1);
  }

  get rows(): Locator {
    return this.courses.main.locator('[data-row]');
  }

  row(title: string): Locator {
    return this.rows.filter({ has: this.menu(title) });
  }

  grip(title: string): Locator {
    return this.row(title).locator('[aria-hidden="true"]').first();
  }

  /** The menu of one course, or of someone who has the path. */
  menu(name: string): Locator {
    return this.page.getByRole('button', { name: `Actions for ${name}`, exact: true });
  }

  async choose(name: string, entry: string): Promise<void> {
    await this.menu(name).click();
    await this.page.getByRole('menuitem', { name: entry, exact: true }).click();
  }

  /** The names of the courses, once they are there: the frame around the page shows before them. */
  async courseTitles(): Promise<string[]> {
    const names = this.rows.getByRole('link');
    await expect(names.first()).toBeVisible();
    return names.allTextContents();
  }

  /** An entry of the menu for the path itself, at the top of its page. */
  async pathAction(entry: string): Promise<void> {
    await this.choose('this path', entry);
  }

  /** The courses of the path, in the order they are in. */
  async expectCourses(titles: readonly string[]): Promise<void> {
    await expect(this.rows.getByRole('link')).toHaveText([...titles]);
  }

  /** Does something that saves, and waits until the page has read itself again after it. */
  async saving(act: () => Promise<void>): Promise<void> {
    const reread = this.page.waitForResponse((response) => response.url().includes('_rsc='));
    await act();
    await (await reread).finished();
  }

  /** Who has the path, one row each. */
  given(name: string): Locator {
    return this.courses.assigned.getByRole('listitem').filter({ has: this.menu(name) });
  }

  /** The learners: a table on a wide screen, a list on a phone. Only one is drawn. */
  get learners(): Locator {
    return this.courses.main
      .getByRole('table', { name: 'Learners on this path' })
      .or(this.courses.main.getByRole('list', { name: 'Learners on this path' }));
  }

  /** Shows only the late learners, and waits for that list: the chips alone are there before it. */
  async showLate(count: number): Promise<void> {
    await this.courses.main
      .getByRole('group', { name: 'Which learners to show' })
      .or(this.courses.main.getByRole('radiogroup', { name: 'Which learners to show' }))
      .getByText(`Overdue (${count})`)
      .click();
    await expect(this.page).toHaveURL(/show=overdue/);
    await expect(this.courses.main.getByText(`${count} learners on this page`)).toBeVisible();
    await expect(this.learners.getByText('Overdue', { exact: true })).toHaveCount(count);
  }
}
