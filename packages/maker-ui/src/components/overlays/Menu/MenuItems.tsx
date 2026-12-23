import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { MenuLabel, MenuList, MenuRow, MenuRowText, MenuSeparator } from './Menu.styles';
import type { MenuEntry, MenuItemEntry } from './Menu.types';
import type { MenuState } from './useMenu';

interface MenuItemsProps {
  items: readonly MenuEntry[];
  menu: MenuState;
}

interface MenuItemRowProps {
  entry: MenuItemEntry;
  index: number;
  menu: MenuState;
  rowRef: (node: HTMLButtonElement | null) => void;
}

/** One `menuitem`; a hint row is named by its label, then its hint. */
function MenuItemRow({ entry, index, menu, rowRef }: MenuItemRowProps): JSX.Element {
  const labelId = `${menu.menuId}-${entry.id}-label`;
  const hintId = `${menu.menuId}-${entry.id}-hint`;
  return (
    <MenuRow
      ref={rowRef}
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={entry.disabled || undefined}
      // WCAG 2.5.3: the name must hold all the row's visible text; IDREFs join with a space.
      aria-labelledby={entry.hint ? `${labelId} ${hintId}` : undefined}
      data-danger={entry.danger || undefined}
      data-hint={entry.hint ? true : undefined}
      onClick={() => menu.select(index)}
      onKeyDown={(event) => menu.onItemKeyDown(index, event)}
    >
      {entry.icon}
      <MenuRowText>
        <span id={labelId}>{entry.label}</span>
        {/* The grid hides this space, but text extraction (axe, copy) needs a word break. */}
        {entry.hint && ' '}
        {entry.hint && <small id={hintId}>{entry.hint}</small>}
      </MenuRowText>
    </MenuRow>
  );
}

/** One entry of the list: a separator, a group label, or an item row. */
function menuEntry(
  entry: MenuEntry,
  index: number,
  menu: MenuState,
  rowRef: MenuItemRowProps['rowRef'],
): JSX.Element {
  if (entry.kind === 'divider') {
    return <MenuSeparator key={entry.id} role="separator" />;
  }
  if (entry.kind === 'label') {
    return (
      <MenuLabel key={entry.id} role="presentation">
        {entry.label}
      </MenuLabel>
    );
  }
  return <MenuItemRow key={entry.id} entry={entry} index={index} menu={menu} rowRef={rowRef} />;
}

/** The `role="menu"` list; moves focus to the active item whenever it changes. */
export function MenuItems({ items, menu }: MenuItemsProps): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  // preventScroll: Popper may not have placed the list yet, so scrolling to it would jump the page.
  useEffect(() => {
    (rows.current[menu.active] ?? list.current)?.focus({ preventScroll: true });
  }, [menu.active]);
  return (
    <MenuList
      ref={list}
      id={menu.menuId}
      role="menu"
      aria-labelledby={menu.triggerId}
      tabIndex={-1}
      data-keyboard={menu.keyboard || undefined}
    >
      {items.map((entry, index) =>
        menuEntry(entry, index, menu, (node) => {
          rows.current[index] = node;
        }),
      )}
    </MenuList>
  );
}
