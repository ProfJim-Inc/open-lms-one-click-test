import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anItem, moduleId, theModules } from '../../../../../../test/modules';
import { renderInTheme } from '../../../../../../test/render';
import { FIELD_ERRORS } from '../../_form/form-copy';
import type { LibraryPick } from '../../_library/pick/find-items';
import { PACKAGE_COPY as P } from '../../_package/package-copy';
import { applyChange } from '../changes';
import { draftOf, FIRST_DRAFT, savedOf, type Draft } from '../draft';
import { EDITOR_COPY as C, LIMIT_COPY } from '../editor-copy';
import { ModulesEditor, type ModulesEditorProps } from '../ModulesEditor';
import type { PackageHost } from '../usePackageItem';

const library = vi.hoisted(() => ({ findItemsAction: vi.fn() }));
vi.mock('../../_library/pick/actions', () => library);
vi.mock('../../_cover/defaults', () => ({ DEFAULT_PICTURES: ['/one.webp'] }));

const packages: PackageHost = {
  note: null,
  ready: vi.fn(),
  take: vi.fn(),
  read: vi.fn(),
};
const GUIDE: LibraryPick = {
  id: 'library-1',
  title: 'Sales guide',
  description: 'Read this first.',
  content: { kind: 'link', url: 'https://example.org/guide', completionRule: 'on_confirm' },
  thumbnailUrl: null,
};
let latest: Draft = [];

function Held({ start, ...props }: { start: Draft } & Partial<ModulesEditorProps>) {
  const [draft, setDraft] = useState(start);
  latest = draft;
  const apply: ModulesEditorProps['apply'] = (change) =>
    setDraft((now) => applyChange(now, change));
  return <ModulesEditor draft={draft} apply={apply} packages={packages} busy={false} {...props} />;
}

const show = (start = draftOf(theModules()), props: Partial<ModulesEditorProps> = {}) =>
  renderInTheme(<Held start={start} {...props} />);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const type = (name: RegExp, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const fromMenu = async (menu: string, entry: string) => {
  await press(menu);
  await userEvent.click(screen.getByRole('menuitem', { name: entry }));
};
/** The dialog for a new item, on the tab where it is typed. */
const openNew = async (module: string) => {
  await press(C.addItemTo(module));
  await userEvent.click(screen.getByRole('tab', { name: C.fromNew }));
};
/** "The basics: Why price comes up, Data safety", for each module. */
const outline = () =>
  latest.map(({ title, items }) => `${title}: ${items.map((item) => item.title).join(', ')}`);
const said = () => screen.getAllByRole('status').at(0)?.textContent;
const name = (place: number) => screen.getByRole('textbox', { name: C.moduleName(place) });

beforeEach(() => {
  vi.resetAllMocks();
  library.findItemsAction.mockResolvedValue({ kind: 'found', items: [GUIDE], next: null });
});
afterEach(cleanup);

describe('the modules', () => {
  it('get a new one at the end, with its name ready to be typed', async () => {
    show();
    await press(C.newModule);
    expect(outline().at(-1)).toBe('Untitled: ');
    await waitFor(() => expect(document.activeElement).toBe(name(3)));
    await userEvent.keyboard('Next steps');
    expect(outline().at(-1)).toBe('Next steps: ');
  });

  it('go back to Untitled when a name is left empty', () => {
    show();
    fireEvent.change(name(1), { target: { value: ' ' } });
    fireEvent.blur(name(1));
    expect((name(1) as HTMLInputElement).value).toBe('Untitled');
  });

  it('move by their menu, which keeps the focus and says where they are', async () => {
    show();
    const menu = C.moduleActions(1, 'The basics');
    await press(menu);
    const up = screen.getByRole('menuitem', { name: C.up });
    expect(up.getAttribute('aria-disabled')).toBe('true');
    await userEvent.click(screen.getByRole('menuitem', { name: C.down }));
    expect(outline()[1]).toMatch(/^The basics/);
    expect(document.activeElement).toBe(button(C.moduleActions(2, 'The basics')));
    expect(said()).toBe('The basics is now module 2 of 2.');
  });

  it('are removed at once when empty, and after a question when not', async () => {
    show();
    await fromMenu(C.moduleActions(2, 'Practice'), C.remove);
    expect(outline()).toHaveLength(1);
    await fromMenu(C.moduleActions(1, 'The basics'), C.remove);
    const question = within(screen.getByRole('alertdialog'));
    expect(question.getByText(C.removeModule(2))).toBeTruthy();
    await userEvent.click(question.getByRole('button', { name: C.remove }));
    // There is always one to add to.
    expect(outline()).toEqual(['Untitled: ']);
  });
});

describe('the items of a module', () => {
  it('are added one after the other, without closing the dialog', async () => {
    show(FIRST_DRAFT);
    await openNew('Untitled');
    type(/^Address/, 'https://learn.example.org/one');
    await press(C.add);
    expect(button(C.added)).toBeTruthy();
    const address = screen.getByRole('textbox', { name: /^Address/ });
    expect((address as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(address);
    type(/^Address/, 'https://learn.example.org/two');
    type(/^Title/, 'The second');
    await press(C.added);
    expect(outline()).toEqual(['Untitled: learn.example.org/one, The second']);
    await press(C.done);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('are not added while something is wrong with them', async () => {
    show(FIRST_DRAFT);
    await openNew('Untitled');
    type(/^Address/, 'learn.example.org');
    await press(C.add);
    expect(screen.getByText(FIELD_ERRORS.url)).toBeTruthy();
    expect(outline()).toEqual(['Untitled: ']);
  });

  it('are changed in the same dialog, which then closes', async () => {
    show();
    await fromMenu(C.itemActions('Why price comes up'), C.change);
    type(/^Title/, 'Price');
    await press(C.save);
    expect(outline()[0]).toBe('The basics: Price, Data safety');
    await waitFor(() => expect(document.activeElement).toBe(button(C.itemActions('Price'))));
  });

  it('keep their type once someone has opened them', async () => {
    const items = [anItem(1, 'Opened', { started: true })];
    show(draftOf({ modules: [{ id: moduleId(1), title: 'One', items }] }));
    await fromMenu(C.itemActions('Opened'), C.change);
    const video = screen.getByRole('radio', { name: C.video });
    expect(video.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(C.kindFixed)).toBeTruthy();
  });

  it('move within their module and to another one', async () => {
    show();
    await fromMenu(C.itemActions('Data safety'), C.up);
    expect(outline()[0]).toBe('The basics: Data safety, Why price comes up');
    expect(document.activeElement).toBe(button(C.itemActions('Data safety')));
    await fromMenu(C.itemActions('Data safety'), C.elsewhere);
    await press(C.move);
    expect(outline()).toEqual(['The basics: Why price comes up', 'Practice: Data safety']);
    expect(said()).toBe('Data safety is now item 1 of 1 in Practice.');
  });

  it('go at once, but a package only after a question, as it cannot be put back', async () => {
    show();
    await fromMenu(C.itemActions('Why price comes up'), C.remove);
    expect(outline()[0]).toBe('The basics: Data safety');
    await fromMenu(C.itemActions('Data safety'), C.remove);
    expect(screen.getByText(C.removePackage)).toBeTruthy();
    expect(outline()[0]).toBe('The basics: Data safety');
  });
});

describe('items from the library', () => {
  const sent = () => savedOf(latest, FIRST_DRAFT)[0]?.items;

  it('go in as they are, say so, and leave the dialog open for the next', async () => {
    show(FIRST_DRAFT);
    await press(C.addItemTo('Untitled'));
    await userEvent.click(await screen.findByRole('button', { name: 'Add Sales guide' }));
    const added = button('Added Sales guide');
    // The second press of a double click.
    await userEvent.click(added);
    expect(outline()).toEqual(['Untitled: Sales guide']);
    expect(screen.getByRole('dialog').textContent).toContain('Sales guide added to Untitled.');
    expect(screen.queryByRole('button', { name: C.add })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: C.fromNew }));
    expect(button(C.add)).toBeTruthy();
    expect(sent()).toEqual([
      { title: 'Sales guide', description: 'Read this first.', libraryItemId: 'library-1' },
    ]);
    await press(C.done);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('are said to be in the module they went to, also when another is chosen after', async () => {
    show();
    await press(C.addItemTo('Practice'));
    await userEvent.click(await screen.findByRole('button', { name: 'Add Sales guide' }));
    await userEvent.click(screen.getByRole('combobox', { name: C.into }));
    await userEvent.click(screen.getByRole('option', { name: /The basics/ }));
    expect(screen.getByRole('dialog').textContent).toContain('Sales guide added to Practice.');
  });

  it('are still copied with another title, and not with another address', async () => {
    show(FIRST_DRAFT);
    await press(C.addItemTo('Untitled'));
    await userEvent.click(await screen.findByRole('button', { name: 'Add Sales guide' }));
    await press(C.done);
    await fromMenu(C.itemActions('Sales guide'), C.change);
    expect(screen.queryByRole('tab')).toBeNull();
    type(/^Title/, 'Our guide');
    await press(C.save);
    expect(sent()).toMatchObject([{ title: 'Our guide', libraryItemId: 'library-1' }]);

    await fromMenu(C.itemActions('Our guide'), C.change);
    type(/^Address/, 'https://example.org/other');
    await press(C.save);
    expect(sent()).toMatchObject([{ content: { url: 'https://example.org/other' } }]);
    expect(sent()?.[0]).not.toHaveProperty('libraryItemId');
  });
});

describe('packages', () => {
  it('are chosen in the same dialog, which says what is saved first', async () => {
    show(undefined, { packages: { ...packages, note: C.packageSaves } });
    await openNew('Practice');
    await userEvent.click(screen.getByRole('radio', { name: C.package }));
    expect(screen.queryByRole('textbox', { name: /^Address/ })).toBeNull();
    expect(screen.getByText(new RegExp(C.packageSaves))).toBeTruthy();
    expect(button(P.choose)).toBeTruthy();
    expect(screen.queryByRole('button', { name: C.add })).toBeNull();
  });

  it('are replaced from the menu, which says that the name and place stay', async () => {
    show();
    await fromMenu(C.itemActions('Data safety'), C.replace);
    expect(within(screen.getByRole('dialog')).getByText(P.itemLead('Data safety'))).toBeTruthy();
  });
});

describe('a course that is full, or being saved', () => {
  it('takes no more items in a full module, and says why', () => {
    const items = Array.from({ length: 100 }, (_, at) => anItem(at + 1, `Item ${at + 1}`));
    show(draftOf({ modules: [{ id: moduleId(1), title: 'Full', items }] }));
    expect(button(C.addItemTo('Full'))).toHaveProperty('disabled', true);
    expect(screen.getByText(LIMIT_COPY.module)).toBeTruthy();
  });

  it('cannot be changed while it is being saved', () => {
    show(undefined, { busy: true });
    expect(name(1)).toHaveProperty('disabled', true);
    expect(button(C.newModule)).toHaveProperty('disabled', true);
    expect(button(C.itemActions('Data safety'))).toHaveProperty('disabled', true);
  });
});
