'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { Coach } from '../../_home/model';
import { ShellLink } from '../../../admin/_ui/parts';
import styles from './coach-talk.module.css';

interface Talk {
  coach: Coach | null;
  isOpen: boolean;
  toggle: () => void;
}

const PANEL_ID = 'coach-talk';
const TalkContext = createContext<Talk>({ coach: null, isOpen: false, toggle: () => undefined });

/** A coach that something opens. */
type Connected = Coach & { href: string };
const isConnected = (coach: Coach): coach is Connected => coach.href !== null;
const isHere = ({ href }: Connected): boolean => href.startsWith('/');

export function CoachPicture({ coach }: { coach: Coach }): JSX.Element {
  return (
    <span className={styles.picture} aria-hidden="true">
      {coach.image === null ? coach.name.charAt(0) : <img src={coach.image} alt="" />}
    </span>
  );
}

function CoachSheet({ coach, onClose }: { coach: Connected; onClose: () => void }): JSX.Element {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    close.current?.focus();
    return () => {
      if (before instanceof HTMLElement) {
        before.focus();
      }
    };
  }, []);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      onClose();
    }
  };
  return (
    <aside id={PANEL_ID} className={styles.sheet} aria-label="Your coach" onKeyDown={onKeyDown}>
      <header className={styles.head}>
        <CoachPicture coach={coach} />
        <b>{coach.name}</b>
        <a href={coach.href} target="_blank" rel="noopener noreferrer">
          New tab
        </a>
        <button ref={close} type="button" onClick={onClose} aria-label="Close your coach">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <iframe
        src={coach.href}
        title={`Talk to ${coach.name}`}
        allow="microphone; autoplay"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      />
    </aside>
  );
}

/**
 * The coach as a tutor beside the page. It is part of the frame, so a talk goes on while the person
 * moves from lesson to lesson. Its page is loaded only once they ask for it.
 */
export function CoachTalk(props: { coach: Coach | null; children: ReactNode }): JSX.Element {
  const { coach, children } = props;
  const [isOpen, setIsOpen] = useState(false);
  const talk = useMemo(
    () => ({ coach, isOpen, toggle: () => setIsOpen((open) => !open) }),
    [coach, isOpen],
  );
  return (
    <TalkContext value={talk}>
      {children}
      {coach !== null && isConnected(coach) && isOpen ? (
        <CoachSheet coach={coach} onClose={() => setIsOpen(false)} />
      ) : null}
    </TalkContext>
  );
}

/**
 * Opens the coach beside the page, or goes to its page when it is one of this site. Before one is
 * connected it is no button: it says so, and promises nothing.
 */
export function TalkButton({
  coach,
  className,
}: {
  coach: Coach;
  className?: string;
}): JSX.Element {
  const { isOpen, toggle } = useContext(TalkContext);
  if (!isConnected(coach)) {
    return <p className={styles.notYet}>Not connected yet</p>;
  }
  if (isHere(coach)) {
    return (
      <ShellLink className={className} href={coach.href}>
        Talk to your coach
      </ShellLink>
    );
  }
  return (
    <button type="button" className={className} aria-expanded={isOpen} onClick={toggle}>
      Talk to your coach
    </button>
  );
}

/** In the bar of every page but the home, which has the coach itself. Only once one is connected. */
export function AskCoach(): JSX.Element | null {
  const { coach, isOpen, toggle } = useContext(TalkContext);
  if (coach === null || !isConnected(coach)) {
    return null;
  }
  if (isHere(coach)) {
    return (
      <ShellLink className={styles.ask} href={coach.href}>
        <CoachPicture coach={coach} />
        <span>Ask your coach</span>
      </ShellLink>
    );
  }
  return (
    <button type="button" className={styles.ask} aria-expanded={isOpen} onClick={toggle}>
      <CoachPicture coach={coach} />
      <span>Ask your coach</span>
    </button>
  );
}
