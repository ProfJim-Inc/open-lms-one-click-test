'use client';

import { usePathname } from 'next/navigation';
import type { CSSProperties, JSX } from 'react';
import { learnerStyle } from '../../../_brand/learner-colors';
import { ShellLink } from '../../../admin/_ui/parts';
import { SkipLink, useFocusMainOnNavigate } from '../../_ui/main-focus';
import { MAIN_ID } from '../../_ui/routes';
import { NAVIGATION, openSection } from '../navigation';
import type { ShellProps } from '../types';
import { AccountMenu } from './AccountMenu';
import { AskCoach, CoachTalk } from './CoachTalk';
import { MakerColors } from './maker-colors';
import { SECTION_ICONS } from './section-icons';
import styles from './shell.module.css';

function Navigation(): JSX.Element {
  const open = openSection(usePathname());
  return (
    <nav className={styles.nav} aria-label="Main">
      {NAVIGATION.map(({ section, label, href }) => (
        <ShellLink
          key={section}
          href={href}
          aria-current={open?.section === section ? open.current : undefined}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <path d={SECTION_ICONS[section]} />
          </svg>
          {label}
        </ShellLink>
      ))}
    </nav>
  );
}

const pictureStyle = (address: string | null): CSSProperties =>
  address === null ? {} : ({ '--picture': `url(${JSON.stringify(address)})` } as CSSProperties);

/** A bar at the top on wide screens. On a phone the menu moves to the bottom, near the thumb. */
export function Shell({
  person,
  brand,
  look,
  background,
  signOutPath,
  coach = null,
  children,
}: ShellProps): JSX.Element {
  useFocusMainOnNavigate();
  // The home has the coach in the page itself.
  const isHome = usePathname() === '/';
  return (
    <div
      className={styles.shell}
      data-menu={person === null ? 'off' : 'on'}
      data-picture={background === null ? undefined : 'own'}
      style={{ ...learnerStyle(look), ...pictureStyle(background) }}
    >
      <CoachTalk coach={coach}>
        <SkipLink className={styles.skip} />
        <header className={styles.header}>
          <div className={styles.bar}>
            <ShellLink className={styles.logo} href="/">
              {brand.picture === null ? brand.logo : <img src={brand.picture} alt={brand.logo} />}
            </ShellLink>
            {person === null ? null : <Navigation />}
          </div>
          {isHome ? null : <AskCoach />}
          {person === null ? null : <AccountMenu person={person} signOutPath={signOutPath} />}
        </header>
        <main id={MAIN_ID} tabIndex={-1} className={styles.main}>
          <MakerColors>{children}</MakerColors>
        </main>
        <footer className={styles.footer}>
          © {new Date().getFullYear()} {brand.owner}
        </footer>
      </CoachTalk>
    </div>
  );
}
