import { type Locator, type Page, type Response } from '@playwright/test';

export const PEOPLE_PATH = '/admin/people';

/** Page object for the admin people screens: the list, one person and the add page. */
export class PeoplePage {
  constructor(private readonly page: Page) {}

  /** Opens the list and waits until the shell reacts to input. */
  async openList(query = ''): Promise<Response | null> {
    return this.open(`${PEOPLE_PATH}${query}`);
  }

  openPerson(id: string): Promise<Response | null> {
    return this.open(`${PEOPLE_PATH}/${id}`);
  }

  openAdd(): Promise<Response | null> {
    return this.open(`${PEOPLE_PATH}/new`);
  }

  private async open(path: string): Promise<Response | null> {
    const response = await this.page.goto(path);
    await this.page.waitForFunction(() => document.cookie.includes('lms_shell_layout='));
    return response;
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  heading(name: string): Locator {
    return this.main.getByRole('heading', { level: 1, name, exact: true });
  }

  // The list

  get search(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search people by name or email' });
  }

  get statusFilter(): Locator {
    return this.main.getByRole('combobox', { name: 'Status' });
  }

  /** The role filter where the content is too narrow for the choices side by side. */
  get roleSelect(): Locator {
    return this.main.getByRole('combobox', { name: 'Role' });
  }

  /** One choice of the role filter on a desktop: "All", "Admins". */
  roleChoice(name: string): Locator {
    return this.main
      .getByRole('group', { name: 'Role' })
      .getByRole('button', { name, exact: true });
  }

  option(name: string): Locator {
    return this.page.getByRole('option', { name, exact: true });
  }

  /** The people shown: table rows on a wide screen, cards on a phone. Only one is drawn. */
  get results(): Locator {
    return this.main.getByRole('region', { name: 'People list' });
  }

  /** The link to one person, whichever layout is drawn. */
  person(name: string): Locator {
    return this.results.getByRole('link', { name });
  }

  /** All that is said about one person: their table row, or their card on a phone. */
  row(name: string | RegExp): Locator {
    const link = this.page.getByRole('link', { name });
    return this.results
      .getByRole('row')
      .or(this.results.getByRole('listitem'))
      .filter({ has: link });
  }

  get people(): Locator {
    return this.results.getByRole('link');
  }

  pageButton(name: 'Previous' | 'Next' | 'First page'): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  /** The list's one way to bring people in. */
  get inviteButton(): Locator {
    return this.main.getByRole('button', { name: 'Invite people', exact: true });
  }

  link(name: string): Locator {
    return this.main.getByRole('link', { name, exact: true });
  }

  // One person

  section(name: string): Locator {
    return this.main.getByRole('region', { name, exact: true });
  }

  button(name: string): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  role(name: string): Locator {
    return this.section('Roles').getByRole('switch', { name: new RegExp(`^${name}`) });
  }

  get dialog(): Locator {
    return this.page.getByRole('alertdialog');
  }

  dialogButton(name: string): Locator {
    return this.dialog.getByRole('button', { name, exact: true });
  }

  /** A refusal or failure, announced at once. */
  get alert(): Locator {
    return this.main.getByRole('alert');
  }

  // Forms (edit details, add a person)

  field(name: 'Name' | 'Email'): Locator {
    return this.main.getByRole('textbox', { name, exact: true });
  }
}
