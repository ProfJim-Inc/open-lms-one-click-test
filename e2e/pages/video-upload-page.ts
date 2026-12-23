import { expect, type Locator, type Page } from '@playwright/test';
import { CoursesPage, COURSES_PATH } from './courses-page';

/** Page object for the page that uploads a course's video. */
export class VideoUploadPage {
  readonly courses: CoursesPage;

  constructor(private readonly page: Page) {
    this.courses = new CoursesPage(page);
  }

  open(courseId: string): Promise<void> {
    return this.courses.open(`${COURSES_PATH}/${courseId}/video`);
  }

  /** Saves a course with nothing in it yet, and goes on to its upload. */
  async startWith(name: string): Promise<void> {
    await this.courses.startCourse(name);
    // The page takes a quick second press on its buttons for a double tap, unless one is between.
    await this.courses.main.getByText('Nothing in this module yet').click();
    await this.courses.toPreview(name);
    await this.button('Save as draft').click();
    await this.courses.link('Upload a video').click();
  }

  /** Opens the picker as a person does. Until the page reacts to input the button does nothing. */
  async choose(path: string): Promise<void> {
    await expect(async () => {
      const picker = this.page.waitForEvent('filechooser', { timeout: 1000 });
      await this.button('Choose a file').click();
      await (await picker).setFiles(path);
    }).toPass();
  }

  get bar(): Locator {
    return this.page.getByRole('progressbar');
  }

  /** What a sighted person reads, not the copy kept for screen readers. */
  text(words: string | RegExp): Locator {
    return this.courses.main.getByText(words).and(this.page.locator(':not([role="status"])'));
  }

  get said(): Locator {
    return this.courses.main.getByRole('status');
  }

  get done(): Locator {
    return this.courses.main.getByRole('heading', { name: 'The video is in the course' });
  }

  get openUploads(): Locator {
    return this.courses.main.getByRole('region', { name: 'Not finished yet' });
  }

  button(name: string): Locator {
    return this.courses.button(name);
  }

  get question(): Locator {
    return this.page.getByRole('alertdialog').or(this.page.getByRole('dialog'));
  }
}
