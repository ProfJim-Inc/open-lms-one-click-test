'use client';

import { Notice } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';

export interface SaidProps {
  text: string | null;
  /** Something is left for someone to do, so it is shown and announced as a warning. */
  leftToDo?: boolean;
}

/** Says what a change did and takes the focus, since the control that made it may be gone. */
export function Said({ text, leftToDo = false }: SaidProps): JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (text !== null) {
      ref.current?.focus();
    }
  }, [text]);
  return text === null ? null : (
    <div ref={ref} tabIndex={-1}>
      <Notice tone={leftToDo ? 'warning' : 'info'} role={leftToDo ? 'alert' : 'status'}>
        {text}
      </Notice>
    </div>
  );
}
