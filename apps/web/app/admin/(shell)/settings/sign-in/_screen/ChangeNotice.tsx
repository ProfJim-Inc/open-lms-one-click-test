'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type JSX } from 'react';
import { VisuallyHidden } from '../../../../_ui/parts';
import { RELOAD } from '../_copy/screen';
import * as S from './styles';
import type { Changes } from './useChanges';

export interface ChangeNoticeProps {
  changes: Changes;
  /** What the card shows; it changes when the page is drawn again. */
  shown: unknown;
}

/**
 * How the last change in a card ended. A change that worked is read out from a region that is
 * always on the page, so it is heard; one that did not is an alert. A change can take away the
 * control that made it (a removed row), so the focus comes here when it is left on nothing.
 */
export function ChangeNotice({ changes, shown }: ChangeNoticeProps): JSX.Element {
  const { said, say } = changes;
  const router = useRouter();
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (said !== null && document.activeElement === document.body) {
      here.current?.focus();
    }
  }, [said, shown]);
  const reload = (): void => {
    say(null);
    router.refresh();
  };
  const done = said?.tone === 'done';
  return (
    <>
      <VisuallyHidden role="status">{done ? said.text : ''}</VisuallyHidden>
      {said === null ? null : (
        <S.Said ref={here} tabIndex={-1}>
          <Notice
            tone={done ? 'info' : 'warning'}
            role={done ? undefined : 'alert'}
            action={
              said.unsure ? (
                <Button size="sm" variant="secondary" onClick={reload}>
                  {RELOAD}
                </Button>
              ) : undefined
            }
          >
            {said.text}
          </Notice>
        </S.Said>
      )}
    </>
  );
}
