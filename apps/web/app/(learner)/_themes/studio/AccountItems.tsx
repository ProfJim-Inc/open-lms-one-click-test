import { ChartIcon, createIcon, ShieldIcon } from '@open-lms/maker-ui';
import type { JSX, MouseEvent } from 'react';
import { ADMIN_HOME } from '../../../admin/_menu/menu';
import { ShellLink } from '../../../admin/_ui/parts';
import type { LearnerPerson } from '../types';
import styles from './account-menu.module.css';

const ICON = { size: 18, strokeWidth: 1.6 };
// Maker has no glyph for it: a door with an arrow out.
const SignOutIcon = createIcon(
  'signOut',
  'M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12h-9',
);

interface LinksProps {
  person: LearnerPerson;
  signOutPath: string | null;
  onChosen: () => void;
}

/** After Cancel these rows move up, under the second press of a double click. */
function ignoreSecondPress(event: MouseEvent): void {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  }
}

export function Links({ person, signOutPath, onChosen }: LinksProps): JSX.Element {
  return (
    <div onMouseDownCapture={ignoreSecondPress} onClickCapture={ignoreSecondPress}>
      <ShellLink className={styles.row} href="/analytics" onClick={onChosen}>
        <ChartIcon {...ICON} />
        Analytics
      </ShellLink>
      {person.hasAdminAccess ? (
        <ShellLink className={styles.row} href={ADMIN_HOME}>
          <ShieldIcon {...ICON} />
          Admin area
        </ShellLink>
      ) : null}
      {signOutPath === null ? null : (
        <form action={signOutPath} method="post">
          <button type="submit" className={styles.row}>
            <SignOutIcon {...ICON} />
            Sign out
          </button>
        </form>
      )}
    </div>
  );
}
