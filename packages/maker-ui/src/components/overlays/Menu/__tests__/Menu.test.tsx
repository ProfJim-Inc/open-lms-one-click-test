import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Dialog } from '../../Dialog';
import { Menu } from '../Menu';
import { menuExamples } from '../Menu.examples';
import type { MenuEntry } from '../Menu.types';
import { TYPEAHEAD_RESET_MS } from '../../../internal';

const onRename = vi.fn();
const onArchive = vi.fn();
const onResend = vi.fn();

const ITEMS: readonly MenuEntry[] = [
  { id: 'rename', label: 'Rename', onSelect: onRename },
  { id: 'resend', label: 'Resend invite', disabled: true, onSelect: onResend },
  { id: 'reset', label: 'Reset password' },
  { kind: 'divider', id: 'd1' },
  { id: 'archive', label: 'Archive', danger: true, onSelect: onArchive },
  { id: 'apply', label: 'Apply theme' },
];

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

function renderMenu(): void {
  renderMaker(
    <>
      <Menu label="Actions for Riverside" items={ITEMS} header={{ title: 'Riverside' }} />
      <button type="button">After</button>
      <p>Elsewhere</p>
    </>,
  );
}

const trigger = () => screen.getByRole('button', { name: 'Actions for Riverside' });
const item = (name: string) => screen.getByRole('menuitem', { name });

async function openWith(key?: string) {
  const user = userEvent.setup();
  renderMenu();
  if (key) {
    trigger().focus();
    await user.keyboard(key);
  } else {
    await user.click(trigger());
  }
  return user;
}

describe('Menu', () => {
  it('is a menu button with a labelled menu', async () => {
    renderMenu();
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger());
    const menu = screen.getByRole('menu', { name: 'Actions for Riverside' });
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(trigger()).toHaveAttribute('aria-controls', menu.id);
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(item('Archive')).toHaveAttribute('data-danger', 'true');
    expect(item('Resend invite')).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens on the first item by click, Enter or ArrowDown, and the last by ArrowUp', async () => {
    await openWith();
    expect(item('Rename')).toHaveFocus();
  });

  it.each([
    ['{Enter}', 'Rename'],
    ['{ArrowDown}', 'Rename'],
    ['{ArrowUp}', 'Apply theme'],
  ])('opens with %s on %s', async (key, name) => {
    await openWith(key);
    expect(item(name)).toHaveFocus();
  });

  // The focused row is washed only in keyboard mode, so a mouse-opened menu never looks hovered.
  it('stays in pointer mode after a click until the arrow keys move', async () => {
    const user = await openWith();
    const menu = screen.getByRole('menu');
    expect(menu).not.toHaveAttribute('data-keyboard');
    await user.keyboard('{ArrowDown}');
    expect(menu).toHaveAttribute('data-keyboard', 'true');
  });

  it('cannot be opened while disabled (for example during a pending row update)', async () => {
    renderMaker(<Menu label="Actions for Riverside" items={ITEMS} disabled />);
    expect(trigger()).toBeDisabled();
    await userEvent.click(trigger());
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('is in keyboard mode when opened from the keyboard', async () => {
    await openWith('{Enter}');
    expect(screen.getByRole('menu')).toHaveAttribute('data-keyboard', 'true');
  });

  it('moves with arrows, Home and End, skipping disabled items and dividers', async () => {
    const user = await openWith();
    await user.keyboard('{ArrowDown}');
    expect(item('Reset password')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Archive')).toHaveFocus();
    await user.keyboard('{End}{ArrowDown}');
    expect(item('Rename')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(item('Apply theme')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item('Rename')).toHaveFocus();
  });

  it('jumps by typeahead, cycling same letters and resetting after a pause', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = await openWith();
    await user.keyboard('a');
    expect(item('Archive')).toHaveFocus();
    await user.keyboard('a');
    expect(item('Apply theme')).toHaveFocus();
    act(() => {
      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);
    });
    await user.keyboard('re');
    expect(item('Rename')).toHaveFocus();
    await user.keyboard('s');
    expect(item('Reset password')).toHaveFocus();
  });

  it('focuses items without scrolling the page', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await openWith();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('selects, closes and returns focus to the button', async () => {
    const user = await openWith();
    await user.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
    await user.click(trigger());
    await user.click(item('Archive'));
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it('ignores clicks on a disabled item', async () => {
    const user = await openWith();
    await user.click(item('Resend invite'));
    expect(onResend).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('closes on Escape with focus back on the button', async () => {
    const user = await openWith();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('closes on an outside click and on Tab', async () => {
    const user = await openWith();
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(trigger());
    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('inside a dialog, Escape closes only the menu', async () => {
    const onClose = vi.fn();
    function InDialog(): JSX.Element {
      const [open] = useState(true);
      return (
        <MotionPreference reducedMotion>
          <Dialog open={open} title="School" onClose={onClose}>
            <Menu label="Row actions" items={ITEMS} />
          </Dialog>
        </MotionPreference>
      );
    }
    const user = userEvent.setup();
    renderMaker(<InDialog />);
    await user.click(screen.getByRole('button', { name: 'Row actions' }));
    expect(item('Rename')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledWith('escape');
  });

  it('has no serious axe violations while open', async () => {
    await openWith();
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(menuExamples)).toEqual([]);
  });
});

describe('Menu item hint', () => {
  it('shows a hint under the label and names the item by both, label first', async () => {
    const hint = 'Folders can be at most 5 levels deep.';
    renderMaker(
      <Menu
        label="Folder actions"
        items={[{ id: 'add', label: 'Add subfolder', disabled: true, hint }]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Folder actions' }));
    const item = screen.getByRole('menuitem', { name: `Add subfolder ${hint}` });
    // axe's Label in Name check reads the visible text; without the space it sees "subfolderFolders".
    expect(item.textContent).toBe(`Add subfolder ${hint}`);
    // The hint is already in the name; describing by it too would read it twice.
    expect(item).not.toHaveAccessibleDescription();
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });
});

describe('Menu label entry', () => {
  const onOverview = vi.fn();
  const LABELLED: readonly MenuEntry[] = [
    { kind: 'label', id: 'name', label: 'Sam Adeyemi' },
    { id: 'overview', label: 'Platform overview', onSelect: onOverview },
    { kind: 'divider', id: 'd1' },
    { id: 'sign-out', label: 'Sign out' },
  ];

  async function openLabelled() {
    const user = userEvent.setup();
    renderMaker(<Menu label="Your account" items={LABELLED} />);
    await user.click(screen.getByRole('button', { name: 'Your account' }));
    return user;
  }

  it('shows the text as plain presentation, not a menuitem', async () => {
    await openLabelled();
    const label = within(screen.getByRole('menu')).getByText('Sam Adeyemi');
    expect(label).toHaveAttribute('role', 'presentation');
    expect(screen.queryByRole('menuitem', { name: 'Sam Adeyemi' })).toBeNull();
    expect(screen.getAllByRole('menuitem').map((row) => row.textContent)).toEqual([
      'Platform overview',
      'Sign out',
    ]);
  });

  it('opens on the first item after the label, and the arrows never land on it', async () => {
    const user = await openLabelled();
    expect(item('Platform overview')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Sign out')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Platform overview')).toHaveFocus();
    await user.keyboard('{ArrowUp}{Home}');
    expect(item('Platform overview')).toHaveFocus();
  });

  it('does nothing when clicked, and the menu stays open', async () => {
    const user = await openLabelled();
    await user.click(screen.getByText('Sam Adeyemi'));
    expect(onOverview).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('has no serious axe violations', async () => {
    await openLabelled();
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });
});

describe('Menu header', () => {
  it('shows a long email title and its caption above the list, outside the menu', async () => {
    const email = 'samantha.adeyemi-okonkwo@riverside-middle-school.example';
    renderMaker(
      <Menu
        label="Your account"
        items={ITEMS}
        header={{ title: email, caption: 'Platform super admin' }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Your account' }));
    const paper = within(screen.getByRole('menu').parentElement as HTMLElement);
    expect(paper.getByText(email).tagName).toBe('B');
    expect(paper.getByText('Platform super admin').tagName).toBe('SMALL');
    expect(within(screen.getByRole('menu')).queryByText(email)).toBeNull();
  });
});
