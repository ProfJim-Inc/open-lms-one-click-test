'use client';

import { initialsOf } from '@open-lms/maker-ui';
import { usePathname } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type JSX,
  type RefObject,
} from 'react';
import { VisuallyHidden } from '../../../admin/_ui/parts';
import type { LearnerPerson } from '../types';
import menuStyles from './account-menu.module.css';
import { Links } from './AccountItems';
import { useAccount } from './account-context';
import { Person } from './Person';
import styles from './shell.module.css';
import { useOwnName, type OwnName } from './use-own-name';

interface AccountMenuProps {
  person: LearnerPerson;
  signOutPath: string | null;
}

type MenuRef = RefObject<HTMLDetailsElement | null>;

/** Closes the menu on Escape once the name is no field any more, on a press anywhere else, and once another page is open. */
function useClosing(menu: MenuRef, { editing, saving, cancel }: OwnName): () => void {
  const pathname = usePathname();
  const close = useCallback(() => menu.current?.removeAttribute('open'), [menu]);
  useEffect(close, [close, pathname]);
  useEffect(() => {
    const onPress = ({ target }: PointerEvent): void => {
      if (target instanceof Node && !menu.current?.contains(target)) {
        close();
      }
    };
    document.addEventListener('pointerdown', onPress);
    return () => document.removeEventListener('pointerdown', onPress);
  }, [menu, close]);
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent): void => {
      if (key !== 'Escape' || !menu.current?.open) {
        return;
      }
      if (editing && !saving) {
        cancel();
      } else {
        close();
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu, close, editing, saving, cancel]);
  return close;
}

/** Leaving the name field, saved or not, goes back to the name; not when the menu was closed. */
function useNameButton(editing: boolean, menu: MenuRef): RefObject<HTMLButtonElement | null> {
  const nameButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing && menu.current?.open) {
      nameButton.current?.focus();
    }
    wasEditing.current = editing;
  }, [editing, menu]);
  return nameButton;
}

function Opener({ name }: { name: string }): JSX.Element {
  return (
    <summary>
      <span aria-hidden="true">{initialsOf(name)}</span>
      {/* Not a span: the frame draws the initials' circle around those. */}
      <VisuallyHidden as="b">{name}, open menu</VisuallyHidden>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m19 9-7 7-7-7" />
      </svg>
    </summary>
  );
}

export function AccountMenu({ person, signOutPath }: AccountMenuProps): JSX.Element {
  const menu = useRef<HTMLDetailsElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const own = useOwnName(person.name, useAccount()?.email);
  const close = useClosing(menu, own);
  const nameButton = useNameButton(own.editing, menu);
  // The chosen link goes away with the menu. A page change moves the focus on from here.
  const chosen = (): void => {
    close();
    menu.current?.querySelector('summary')?.focus();
  };
  const onBlur = ({ relatedTarget }: FocusEvent): void => {
    if (relatedTarget instanceof Node && !menu.current?.contains(relatedTarget)) {
      close();
    }
  };
  const onToggle = (): void => {
    setIsOpen(menu.current?.open ?? false);
    if (!menu.current?.open) {
      own.cancel();
    }
  };
  return (
    <>
      <details ref={menu} className={styles.account} onBlur={onBlur} onToggle={onToggle}>
        <Opener name={own.name} />
        <div className={menuStyles.menu}>
          <Person own={own} nameButton={nameButton} />
          <hr className={menuStyles.line} />
          <Links person={person} signOutPath={signOutPath} onChosen={chosen} />
        </div>
      </details>
      {/* A closed menu hides its own message, so a save that fails by then is told here. */}
      <VisuallyHidden role="status">{(isOpen ? null : own.problem) ?? own.said}</VisuallyHidden>
    </>
  );
}
