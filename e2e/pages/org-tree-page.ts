import { type Locator, type Page } from '@playwright/test';
import { AdminShellPage } from './admin-shell-page';

export const ORG_TREE_PATH = '/admin/organisation';
type DialogRole = 'dialog' | 'alertdialog';

/** Page object for the Teams section: the tree, the card of the chosen unit, and its dialogs. */
export class OrgTreePage {
  constructor(private readonly page: Page) {}

  /** Opens the section, on one unit when given, and waits until it reacts to input. */
  open(unit?: string): Promise<void> {
    const query = unit === undefined ? '' : `?unit=${unit}`;
    return new AdminShellPage(this.page).openShell(`${ORG_TREE_PATH}${query}`);
  }

  get main(): Locator {
    return this.page.getByRole('main');
  }

  // The tree

  get tree(): Locator {
    return this.main.getByRole('tree', { name: 'Organisation tree' });
  }

  get rows(): Locator {
    return this.tree.getByRole('treeitem');
  }

  /** A unit's row, by its whole name. */
  row(name: string): Locator {
    return this.tree.getByRole('treeitem', { name: new RegExp(`^${name} (division|team), `) });
  }

  /** A row that is not a unit: more to load, or a group that could not be loaded. */
  otherRow(name: string | RegExp): Locator {
    return this.tree.getByRole('treeitem', { name });
  }

  /** What a mouse or a thumb opens a unit with. Screen readers and keys use the row itself. */
  toggle(name: string): Locator {
    return this.row(name).locator('[aria-hidden="true"]').first();
  }

  get search(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search divisions and teams' });
  }

  get results(): Locator {
    return this.main.getByRole('list', { name: 'Divisions and teams found' });
  }

  result(name: string): Locator {
    return this.results.getByRole('button', { name });
  }

  // The chosen unit

  card(name: string): Locator {
    return this.main.getByRole('region', { name, exact: true });
  }

  get people(): Locator {
    return this.main.getByRole('list', { name: 'People in this unit' }).getByRole('listitem');
  }

  get peopleList(): Locator {
    return this.main.getByRole('list', { name: 'People in this unit' });
  }

  get peopleSearch(): Locator {
    return this.main.getByRole('searchbox', { name: 'Search people in this unit' });
  }

  get addPeople(): Locator {
    return this.main.getByRole('button', { name: /^Add people/ });
  }

  /** Finds a person by part of their name and chooses them: the question to add them follows. */
  async pickPerson(text: string, name: string): Promise<void> {
    await this.addPeople.click();
    await this.page.getByRole('combobox', { name: 'Find a person' }).fill(text);
    await this.page.getByRole('option', { name: new RegExp(name) }).click();
  }

  /** Every way to remove someone from the unit, or the one for the person named. */
  removeFromUnit(name?: string): Locator {
    return this.main.getByRole('button', {
      name: name === undefined ? /^Remove from unit/ : `Remove from unit: ${name}`,
    });
  }

  get toRoles(): Locator {
    return this.main.getByRole('link', { name: 'Change managers on the Roles page' });
  }

  get managers(): Locator {
    return this.main.getByRole('list', { name: 'Managers of this unit' }).getByRole('listitem');
  }

  button(name: string): Locator {
    return this.main.getByRole('button', { name, exact: true });
  }

  get back(): Locator {
    return this.button('Back to the tree');
  }

  // Dialogs

  dialog(role: DialogRole = 'dialog'): Locator {
    return this.page.getByRole(role);
  }

  dialogButton(name: string, role: DialogRole = 'dialog'): Locator {
    return this.dialog(role).getByRole('button', { name, exact: true });
  }

  get nameField(): Locator {
    return this.dialog().getByRole('textbox', { name: 'Name' });
  }

  place(name: string | RegExp): Locator {
    return this.dialog().getByRole('radio', { name });
  }

  get placeSearch(): Locator {
    return this.dialog().getByRole('searchbox', { name: 'Search for the new place' });
  }

  /** Found by its attributes: on a phone the card hides the tree, which roles do not see through. */
  get chosen(): Locator {
    return this.page.locator('[role="treeitem"][aria-selected="true"]');
  }

  /** What a screen reader is told without moving. */
  said(text: string | RegExp): Locator {
    return this.page.getByRole('status').filter({ hasText: text });
  }
}
