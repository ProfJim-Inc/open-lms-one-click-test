'use client';

import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import { FocusRoot } from './Video.styles';

/** Something that replaced what the learner was using: it takes focus so it is read out. */
export function Focused({ children }: { children: ReactNode }): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  return (
    <FocusRoot ref={root} tabIndex={-1}>
      {children}
    </FocusRoot>
  );
}
