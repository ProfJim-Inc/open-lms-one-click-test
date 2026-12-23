import { type Locator, type Page, type Response } from '@playwright/test';

export const GROUPS_PATH = '/admin/people/groups';

/** Page object for the admin groups screens: the list, one group and the new group page. */
export class GroupsPage {
  constructor(private readonly page: Page) {}

  /** Opens the list and waits until the shell reacts to input. */
  openList(query = ''): Promise<Response | null> {
    return this.open(`${GROUPS_PATH}${query}`);
  }

  openGroup(id: string): Promise<Response | null> {
    return this.open(`${GROUPS_PATH}/${id}`);
  }

  openNew(): Promise<Response | null> {
    return this.open(`${GROUPS_PATH}/new`);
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

  link(name: string): Locator {
    return this.main.getByRole('link', { name, exact: true });
  }

  button(name: string): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  /** The link to the people list, or to the groups list, above either of them. */
  tab(name: 'People' | 'Groups'): Locator {
    return this.main
      .getByRole('tablist', { name: 'People and groups' })
      .getByRole('tab', { name, exact: true });
  }

  // The list

  get search(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search groups by name' });
  }

  /** The groups shown: table rows on a wide screen, cards on a phone. Only one is drawn. */
  get results(): Locator {
    return this.main.getByRole('region', { name: 'Groups list' });
  }

  get groups(): Locator {
    return this.results.getByRole('link');
  }

  get newButton(): Locator {
    return this.button('New group');
  }

  get newDialog(): Locator {
    return this.page.getByRole('dialog', { name: 'New group' });
  }

  newField(name: 'Name' | 'Description'): Locator {
    return this.newDialog.getByRole('textbox', { name, exact: true });
  }

  get makeButton(): Locator {
    return this.newDialog.getByRole('button', { name: 'Make group' });
  }

  // One group

  section(name: 'Details' | 'Members' | 'Delete group'): Locator {
    return this.main.getByRole('region', { name, exact: true });
  }

  get memberSearch(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search members by name or email' });
  }

  get memberResults(): Locator {
    return this.main.getByRole('region', { name: 'Members list' });
  }

  get members(): Locator {
    return this.memberResults.getByRole('link');
  }

  /** On a phone the link also says the email and how the person is in the group. */
  member(name: string): Locator {
    return this.memberResults.getByRole('link', { name });
  }

  /** The control that opens the people picker. */
  get picker(): Locator {
    return this.section('Members').getByRole('button', { name: /^Add a person/ });
  }

  get pickerSearch(): Locator {
    return this.page.getByRole('combobox', { name: 'Search people by name or email' });
  }

  option(name: string | RegExp): Locator {
    return this.page.getByRole('option', { name });
  }

  /** Finds a person in the picker and chooses them; they are not added yet. */
  async pick(query: string, name: string | RegExp): Promise<void> {
    await this.picker.click();
    await this.pickerSearch.fill(query);
    await this.option(name).click();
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

  field(name: 'Name' | 'Description'): Locator {
    return this.main.getByRole('textbox', { name, exact: true });
  }
}
