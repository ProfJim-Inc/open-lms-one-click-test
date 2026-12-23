import { expect, type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from './admin-shell-page';

export const COURSES_PATH = '/admin/courses';
export const REPORT_PATH = '/admin/analytics';
// Must match KEPT_COURSE_KEY in apps/web/app/admin/(shell)/courses/_new/kept-course.ts.
export const KEPT_COURSE_KEY = 'open-lms.new-course.v3';

/** Page object for the admin course screens: the list, one course, the form and the report. */
export class CoursesPage {
  private readonly shell: AdminShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AdminShellPage(page);
  }

  /** Opens an address and waits until the page reacts to input. */
  open(path = COURSES_PATH): Promise<void> {
    return this.shell.openShell(path);
  }

  openCourse(id: string): Promise<void> {
    return this.open(`${COURSES_PATH}/${id}`);
  }

  /** Drops the unfinished course this tab keeps, so the next one starts from an empty form. */
  private async forgetKeptCourse(): Promise<void> {
    await this.page.evaluate((key) => {
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // A tab with no page open yet has no storage, and keeps nothing.
      }
    }, KEPT_COURSE_KEY);
  }

  /** Names a new course, from an empty form, and goes on to its content. */
  async startCourse(name: string): Promise<void> {
    await this.forgetKeptCourse();
    await this.open(`${COURSES_PATH}/new`);
    await this.field('Course name').fill(name);
    await this.button('Next: add content').click();
  }

  /**
   * Goes to the last step and touches the page there. A press on that step's buttons within a
   * moment of the last one counts as a double tap and does nothing, unless one elsewhere is between.
   */
  async toPreview(name: string): Promise<void> {
    await this.button('Next: preview').click();
    await this.details.getByText(name, { exact: true }).click();
  }

  /** Opens the dialog for a new item of a module, on the tab where it is typed or uploaded. */
  async startItem(module = 'Untitled'): Promise<void> {
    await this.button(`Add item to ${module}`).click();
    await this.dialog.getByRole('tab', { name: 'New link or file' }).click();
  }

  /**
   * Publishes a saved draft from its own page: by way of the last step, as nothing else publishes.
   * It touches the page there first, for the reason `toPreview` gives.
   */
  async publishDraft(): Promise<void> {
    await this.button('Next: preview').click();
    await this.heading('Preview and publish').waitFor();
    await this.main.getByRole('heading', { name: 'Curriculum' }).click();
    await this.button(/^Publish/).click();
  }

  /** Adds a page to a module, the first of a new course unless told otherwise. */
  async addPage(address: string, module = 'Untitled', title = ''): Promise<void> {
    await this.startItem(module);
    await this.dialogField('Address').fill(address);
    await this.dialogField('Title').fill(title);
    await this.dialogButton('Add').click();
    await this.dialogButton('Done').click();
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  /** The card with a course's picture, name and facts. */
  get details(): Locator {
    return this.main.getByRole('group', { name: 'Course details' });
  }

  heading(name: string): Locator {
    return this.main.getByRole('heading', { level: 1, name, exact: true });
  }

  get search(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search courses by title' });
  }

  filter(name: 'Status' | 'Type'): Locator {
    return this.dialog.getByRole('combobox', { name });
  }

  option(name: string): Locator {
    return this.page.getByRole('option', { name, exact: true });
  }

  get cards(): Locator {
    return this.main.getByRole('list', { name: 'Courses' }).getByRole('link');
  }

  course(name: string): Locator {
    return this.main.getByRole('link', { name });
  }

  button(name: string | RegExp): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  link(name: string | RegExp): Locator {
    return this.main.getByRole('link', { name, exact: true });
  }

  field(name: string): Locator {
    return this.main.getByRole('textbox', { name });
  }

  get dialog(): Locator {
    return this.page.getByRole('dialog');
  }

  /** The question asked before something is taken away. */
  confirm(name: string): Locator {
    return this.page.getByRole('alertdialog').getByRole('button', { name, exact: true });
  }

  dialogField(name: string): Locator {
    return this.dialog.getByRole('textbox', { name });
  }

  dialogButton(name: string): Locator {
    return this.dialog.getByRole('button', { name, exact: true });
  }

  /** The groups and teams the course is assigned to. */
  get assigned(): Locator {
    return this.main.getByRole('region', { name: 'Assigned to' });
  }

  /** Opens the assign popup and chooses a group or team by its name. */
  async chooseAudience(name: string): Promise<void> {
    await this.dialog.getByRole('button', { name: /^Group or team/ }).click();
    await this.page.getByRole('combobox', { name: 'Search groups and teams' }).fill(name);
    // The list first opens unfiltered and still moves, so a click then can miss.
    await expect(this.page.getByRole('option').first()).toContainText(name);
    await this.page
      .getByRole('option', { name: new RegExp(`^${name} (Group|Division|Team)`) })
      .click();
  }

  person(name: string): Locator {
    return this.dialog.getByRole('checkbox', { name });
  }

  /** The learners: a table on a wide screen, a list on a phone. Only one is drawn. */
  get learners(): Locator {
    return this.main
      .getByRole('table', { name: 'Learners of this course' })
      .or(this.main.getByRole('list', { name: 'Learners of this course' }));
  }
}
