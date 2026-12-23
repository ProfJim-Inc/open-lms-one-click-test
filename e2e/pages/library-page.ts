import { type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from './admin-shell-page';

export const LIBRARY_PATH = '/admin/courses/library';

/** Page object for the library: the list, and the popup that adds to it. */
export class LibraryPage {
  private readonly shell: AdminShellPage;

  constructor(private readonly page: Page) {
    this.shell = new AdminShellPage(page);
  }

  /** Opens an address and waits until the page reacts to input. */
  open(path = LIBRARY_PATH): Promise<void> {
    return this.shell.openShell(path);
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  get heading(): Locator {
    return this.main.getByRole('heading', { level: 1, name: 'Library' });
  }

  get search(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search the library' });
  }

  get type(): Locator {
    return this.main.getByRole('combobox', { name: 'Type' });
  }

  get cards(): Locator {
    return this.main.getByRole('list', { name: 'Library' }).getByRole('listitem');
  }

  button(name: string): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  get dialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Add an item' });
  }

  dialogButton(name: string): Locator {
    return this.dialog.getByRole('button', { name, exact: true });
  }

  field(name: string): Locator {
    return this.dialog.getByRole('textbox', { name });
  }

  async chooseType(name: string): Promise<void> {
    await this.type.click();
    await this.page.getByRole('option', { name, exact: true }).click();
  }
}
