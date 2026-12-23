'use client';

import { Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';

export type Message = { tone: 'done' | 'failed'; text: string } | null;

/** Always in the page, so what comes of saving is read out. */
export function Outcome({ message }: { message: Message }): JSX.Element {
  const show = (tone: 'done' | 'failed') => (message?.tone === tone ? message.text : null);
  const [done, failed] = [show('done'), show('failed')];
  return (
    <div>
      <div role="status">{done ? <Notice tone="info">{done}</Notice> : null}</div>
      <div role="alert">{failed ? <Notice tone="warning">{failed}</Notice> : null}</div>
    </div>
  );
}
