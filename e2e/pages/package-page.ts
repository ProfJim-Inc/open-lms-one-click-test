import { type FrameLocator, type Locator, type Page } from '@playwright/test';
import { LearnerPage } from './learner-page';

/** The course page of an uploaded package, and the content it plays. */
export class PackagePage extends LearnerPage {
  constructor(private readonly tab: Page) {
    super(tab);
  }

  get frame(): Locator {
    return this.main.locator('iframe');
  }

  get lesson(): FrameLocator {
    return this.main.frameLocator('iframe');
  }

  /** A button of the content itself, inside the frame. */
  inLesson(name: string): Locator {
    return this.lesson.getByRole('button', { name, exact: true });
  }

  /** Which page of the content is open: "Page 1 of 11". */
  get place(): Locator {
    return this.lesson.getByRole('status');
  }

  async start(name = 'Start the course'): Promise<void> {
    await this.button(name).click();
    await this.inLesson('Read on').waitFor();
  }

  note(words: string | RegExp): Locator {
    return this.main.getByText(words);
  }

  /** What the browser does when the learner comes back to this tab. */
  comeBack(): Promise<void> {
    return this.tab.evaluate(() => void window.dispatchEvent(new Event('focus')));
  }
}
