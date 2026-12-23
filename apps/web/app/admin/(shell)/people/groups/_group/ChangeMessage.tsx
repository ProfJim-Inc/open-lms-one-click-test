'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type JSX } from 'react';
import type { Refused } from '../_actions/outcome';
import { reasonText } from '../_copy/groups';
import type { GroupChanges, Message, Place } from './useGroupChanges';

// After these the page is drawn again without the control that was used, so a reason shown
// beside it would go too.
const TAKES_CONTROL_AWAY: ReadonlySet<Refused['reason']> = new Set(['synced', 'not_allowed']);

/** Why a change did not happen, shown where it was made, or at the top when that place goes. */
export const problemMessage = (place: Place, { reason, requestId }: Refused): Message => ({
  place: TAKES_CONTROL_AWAY.has(reason) ? 'page' : place,
  tone: 'problem',
  text: reasonText(reason, requestId),
  unsure: reason === 'unreachable',
});

/** How the last change made at this place ended. A problem is announced at once. */
export function ChangeMessage(props: { changes: GroupChanges; place: Place }): JSX.Element | null {
  const { message, say } = props.changes;
  const router = useRouter();
  if (message === null || message.place !== props.place) {
    return null;
  }
  const reload = (): void => {
    say(null);
    router.refresh();
  };
  return (
    <Notice
      tone={message.tone === 'done' ? 'info' : 'warning'}
      role={message.tone === 'done' ? 'status' : 'alert'}
      action={
        message.unsure ? (
          <Button size="sm" variant="secondary" onClick={reload}>
            Reload
          </Button>
        ) : undefined
      }
    >
      {message.text}
    </Notice>
  );
}

export interface PageMessageProps {
  changes: GroupChanges;
  /** What the page shows; it changes when the page is drawn again. */
  shown: unknown;
}

/** A reason that takes a control away. Focus comes here, as the control had it. */
export function PageMessage({ changes, shown }: PageMessageProps): JSX.Element {
  const here = useRef<HTMLDivElement>(null);
  const message = changes.message?.place === 'page' ? changes.message : null;
  useEffect(() => {
    if (message !== null) {
      here.current?.focus();
    }
  }, [message]);
  useEffect(() => {
    if (message !== null && document.activeElement === document.body) {
      here.current?.focus();
    }
  }, [message, shown]);
  return (
    <div ref={here} tabIndex={-1} style={{ outline: 'none' }} hidden={message === null}>
      <ChangeMessage changes={changes} place="page" />
    </div>
  );
}
