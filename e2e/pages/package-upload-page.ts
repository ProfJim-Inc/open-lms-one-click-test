import { expect, type Locator, type Page } from '@playwright/test';
import { CoursesPage, COURSES_PATH } from './courses-page';

/** Page object for uploading a package, on a course's own page or in a dialog over its modules. */
export class PackageUploadPage {
  readonly courses: CoursesPage;

  private readonly place: Locator;

  constructor(
    private readonly page: Page,
    where: 'page' | 'dialog' = 'page',
  ) {
    this.courses = new CoursesPage(page);
    this.place = where === 'page' ? this.courses.main : this.courses.dialog;
  }

  open(courseId: string): Promise<void> {
    return this.courses.open(`${COURSES_PATH}/${courseId}/package`);
  }

  /** Opens the picker as a person does. Until the page reacts to input the button does nothing. */
  async choose(path: string): Promise<void> {
    await expect(async () => {
      const picker = this.page.waitForEvent('filechooser', { timeout: 1000 });
      await this.page.getByRole('button', { name: 'Choose a file' }).click();
      await (await picker).setFiles(path);
    }).toPass();
  }

  get bar(): Locator {
    return this.page.getByRole('progressbar');
  }

  /** What a sighted person reads, not the copy kept for screen readers. */
  text(words: string | RegExp): Locator {
    return this.place.getByText(words).and(this.page.locator(':not([role="status"])'));
  }

  get said(): Locator {
    return this.place.getByRole('status');
  }

  private part(name: string): Locator {
    return this.place.getByRole('heading', { level: 2, name, exact: true });
  }

  get checking(): Locator {
    return this.part('Checking the package');
  }

  get done(): Locator {
    return this.part('The package is in the course');
  }

  /** What is said about a file that was not taken. */
  refused(fileName: string): Locator {
    return this.part(`${fileName} was not added`);
  }

  get question(): Locator {
    return this.page.getByRole('alertdialog').or(this.page.getByRole('dialog'));
  }
}
