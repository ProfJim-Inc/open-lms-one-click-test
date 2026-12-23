import type { Locator, Page } from '@playwright/test';

export const IMPORT_PATH = '/admin/people/import';

/** Page object for importing people from a CSV file. */
export class PeopleImportPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto(IMPORT_PATH);
    await this.page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  heading(name: string | RegExp): Locator {
    return this.main.getByRole('heading', { name });
  }

  button(name: string | RegExp): Locator {
    return this.main.getByRole('button', { name });
  }

  /** The files a person would pick in the browser's own window. */
  async choose(text: string, name = 'people.csv'): Promise<void> {
    const mimeType = name.endsWith('.csv') ? 'text/csv' : 'application/octet-stream';
    await this.main
      .locator('input[type="file"]')
      .setInputFiles({ name, mimeType, buffer: Buffer.from(text) });
  }

  get counts(): Locator {
    return this.main.getByRole('list', { name: 'What is in the file' }).getByRole('listitem');
  }

  lines(title: string): Locator {
    return this.main.getByRole('list', { name: title }).getByRole('listitem');
  }

  /** Those with a step left before their new role works, a list for each step. */
  get stepsLeft(): Locator {
    return this.main.getByRole('list', { name: 'Who this is about' });
  }

  get alerts(): Locator {
    return this.main.getByRole('alert');
  }

  get leaveQuestion(): Locator {
    return this.page.getByRole('alertdialog', { name: 'Leave while people are being imported?' });
  }

  get leaveUnsureQuestion(): Locator {
    return this.page.getByRole('alertdialog', { name: /^Leave before this page knows/ });
  }
}
