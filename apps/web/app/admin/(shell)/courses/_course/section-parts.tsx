'use client';

import { Button, Notice } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useRef, type JSX } from 'react';

export interface SectionMessage {
  text: string;
  /** False when the change did not happen. */
  ok: boolean;
}

/** What came of a change. Both regions stay in the page, so a screen reader hears the text arrive. */
export function ChangeMessage({ message }: { message: SectionMessage | null }): JSX.Element {
  return (
    <>
      <div role="status">{message?.ok ? <Notice tone="info">{message.text}</Notice> : null}</div>
      <div role="alert">
        {message && !message.ok ? <Notice tone="warning">{message.text}</Notice> : null}
      </div>
    </>
  );
}

/** Why a section's list is not shown, with a way to ask again. */
export function SectionProblem({ text }: { text: string }): JSX.Element {
  const router = useRouter();
  const reload = (
    <Button size="sm" variant="secondary" onClick={() => router.refresh()}>
      Reload
    </Button>
  );
  return (
    <Notice tone="warning" action={reload}>
      {text}
    </Notice>
  );
}

/** The last name asked about, so the question keeps it while its dialog closes. */
export function useLast(name: string | undefined): string {
  const last = useRef('');
  if (name !== undefined) {
    last.current = name;
  }
  return last.current;
}
