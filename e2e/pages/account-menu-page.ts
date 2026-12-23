import type { Locator, Page } from '@playwright/test';

/** Page object for the learner's account menu, by role and name. */
export class AccountMenuPage {
  constructor(private readonly page: Page) {}

  /** Opens and closes the menu; shows the person's initials. */
  get button(): Locator {
    return this.header.locator('summary');
  }

  /** What the open menu holds. */
  get panel(): Locator {
    return this.header.locator('details[open] > div');
  }

  /** The name with its pencil: one button, for who can change it. */
  get nameButton(): Locator {
    return this.panel.getByRole('button', { name: /, change your name$/ });
  }

  get field(): Locator {
    return this.panel.getByRole('textbox', { name: 'Your name' });
  }

  get problem(): Locator {
    return this.panel.getByRole('alert');
  }

  /** What a screen reader hears; it outlives the open menu. */
  get said(): Locator {
    return this.header.getByRole('status');
  }

  action(name: 'Save' | 'Cancel' | 'Sign out'): Locator {
    return this.panel.getByRole('button', { name });
  }

  text(words: string): Locator {
    return this.panel.getByText(words, { exact: true });
  }

  async open(path = '/'): Promise<void> {
    await this.page.goto(path);
    await this.button.click();
  }

  private get header(): Locator {
    return this.page.getByRole('banner');
  }
}
