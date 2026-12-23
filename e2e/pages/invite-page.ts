import { type Locator, type Page, type Response } from '@playwright/test';

/** Page object for inviting people: the dialog, an invite's own actions, the page behind a link. */
export class InvitePage {
  constructor(private readonly page: Page) {}

  private get main(): Locator {
    return this.page.getByRole('main');
  }

  // The dialog on the people list

  get openButton(): Locator {
    return this.main.getByRole('button', { name: 'Invite people', exact: true });
  }

  get dialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Invite people' });
  }

  get emails(): Locator {
    return this.dialog.getByRole('textbox', { name: /^Emails/ });
  }

  get role(): Locator {
    return this.dialog.getByRole('combobox', { name: 'Role' });
  }

  get team(): Locator {
    return this.dialog.getByRole('button', { name: /^Team \(optional\)/ });
  }

  option(name: string): Locator {
    return this.page.getByRole('option', { name: new RegExp(`^${name}`) });
  }

  get send(): Locator {
    return this.dialog.getByRole('button', { name: 'Send invites', exact: true });
  }

  get cancel(): Locator {
    return this.dialog.getByRole('button', { name: 'Cancel', exact: true });
  }

  // What happened to each address

  get results(): Locator {
    return this.page.getByRole('dialog', { name: 'Invite results' });
  }

  /** The one line that sums the send up; it takes focus when the results show. */
  get summary(): Locator {
    return this.results.getByRole('heading', { level: 3 });
  }

  result(email: string): Locator {
    return this.results.getByRole('listitem').filter({ hasText: email });
  }

  get done(): Locator {
    return this.results.getByRole('button', { name: 'Done', exact: true });
  }

  // One person's invite, from their row or their page

  menu(name: string): Locator {
    return this.main.getByRole('button', { name: `Invite actions for ${name}`, exact: true });
  }

  /** Every row's invite menu: none for a person who may not invite. */
  get menus(): Locator {
    return this.main.getByRole('button', { name: /^Invite actions for/ });
  }

  menuItem(name: 'Send invite' | 'Resend invite' | 'Cancel invite'): Locator {
    return this.page.getByRole('menuitem', { name, exact: true });
  }

  get question(): Locator {
    return this.page.getByRole('alertdialog');
  }

  /** How sending again or cancelling ended, announced without taking focus. */
  get said(): Locator {
    return this.main.getByRole('status').filter({ hasText: /invite/i });
  }

  /** The box around what was said, which takes the focus when the control that asked is gone. */
  get saidBox(): Locator {
    const notice = this.page.getByRole('status').filter({ hasText: /invite/i });
    return this.main.locator('[tabindex="-1"]').filter({ has: notice });
  }

  get refused(): Locator {
    return this.main.getByRole('alert');
  }

  get linkDialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Invite link' });
  }

  get card(): Locator {
    return this.main.getByRole('region', { name: 'Invite', exact: true });
  }

  // The page behind a link

  openLink(part: string): Promise<Response | null> {
    return this.page.goto(`/invite/${part}`);
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  /** The text under the heading. */
  get lead(): Locator {
    return this.heading.locator('xpath=following-sibling::p[1]');
  }

  get continueButton(): Locator {
    return this.page.getByRole('button', { name: 'Continue to sign in', exact: true });
  }

  // Creating a first password on the page behind a link

  get password(): Locator {
    return this.page.getByLabel('Password', { exact: true });
  }

  get confirm(): Locator {
    return this.page.getByLabel('Confirm password', { exact: true });
  }

  /** The button inside a field that shows what was typed there, or hides it again. */
  reveal(does: 'Show' | 'Hide', field: 'password' | 'confirmed password'): Locator {
    return this.page.getByRole('button', { name: `${does} ${field}`, exact: true });
  }

  get createButton(): Locator {
    return this.page.getByRole('button', { name: 'Create password', exact: true });
  }

  /** A problem that is no field's fault. Next.js keeps an alert of its own outside the main. */
  get problem(): Locator {
    return this.main.getByRole('alert');
  }

  get tryAgain(): Locator {
    return this.main.getByRole('button', { name: 'Try again', exact: true });
  }

  get signInButton(): Locator {
    return this.page.getByRole('button', { name: 'Sign in', exact: true });
  }

  async typePasswords(password: string, confirm = password): Promise<void> {
    await this.password.fill(password);
    await this.confirm.fill(confirm);
  }
}
