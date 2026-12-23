import type { JSX, KeyboardEvent } from 'react';
import { IconButton } from '../../actions/IconButton';
import { MenuHeader, MenuPaper, MenuPopper } from './Menu.styles';
import type { MenuProps, MenuTriggerProps } from './Menu.types';
import { MenuItems } from './MenuItems';
import { openMove } from './menuModel';
import { useMenu } from './useMenu';
import type { MenuState } from './useMenu';
import { MoreIcon } from '../../../icons';

const OFFSET = [{ name: 'offset', options: { offset: [0, 4] } }];

function triggerProps(menu: MenuState, disabled?: boolean): MenuTriggerProps {
  return {
    disabled,
    ref: menu.trigger,
    id: menu.triggerId,
    'aria-haspopup': 'menu',
    'aria-expanded': menu.open,
    'aria-controls': menu.open ? menu.menuId : undefined,
    // detail 0: the click came from Enter or Space on the button, not a pointer.
    onClick: (event) => (menu.open ? menu.close(true) : menu.show('first', event.detail === 0)),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      const at = openMove(event.key);
      if (at && !menu.open) {
        event.preventDefault();
        menu.show(at, true);
      }
    },
  };
}

function MoreTrigger({ label, ...props }: MenuTriggerProps & { label: string }): JSX.Element {
  return (
    <IconButton {...props} aria-label={label}>
      <MoreIcon size={18} strokeWidth={2.6} />
    </IconButton>
  );
}

/** Maker menu button (v14 `.menu`) for row actions: roving focus, typeahead, danger items. */
export function Menu({
  label,
  items,
  renderTrigger,
  header,
  placement,
  onOpenChange,
  disabled,
}: MenuProps): JSX.Element {
  const menu = useMenu(items, onOpenChange);
  const props = triggerProps(menu, disabled);
  return (
    <>
      {renderTrigger ? renderTrigger(props) : <MoreTrigger {...props} label={label} />}
      <MenuPopper
        role="presentation"
        open={menu.open}
        anchorEl={() => menu.trigger.current as HTMLElement}
        placement={placement ?? 'bottom-end'}
        modifiers={OFFSET}
      >
        <MenuPaper ref={menu.paper}>
          {header ? (
            <MenuHeader>
              <b>{header.title}</b>
              {header.caption ? <small>{header.caption}</small> : null}
            </MenuHeader>
          ) : null}
          <MenuItems items={items} menu={menu} />
        </MenuPaper>
      </MenuPopper>
    </>
  );
}
