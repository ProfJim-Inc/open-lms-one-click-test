'use client';

import { Spinner } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import * as C from '../_copy/import';
import * as S from './styles';

// Often enough to know that it still runs, without talking over everything else.
const SAID_EVERY = 30;
const ABOUT_ID = 'import-working-about';

/** How long it has been going on. The API does not say how far it is, so neither does the page. */
export function Elapsed(): JSX.Element {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  const said = seconds - (seconds % SAID_EVERY);
  return (
    <>
      <S.Soft aria-hidden="true">{C.elapsedCopy(seconds)}</S.Soft>
      <VisuallyHidden role="status">{said > 0 ? C.stillWorking(said) : ''}</VisuallyHidden>
    </>
  );
}

export interface WorkingProps {
  title: string;
  about: string;
  children?: ReactNode;
}

/** Something is running. Focus comes here, since the button that started it is gone. */
export function Working({ title, about, children }: WorkingProps): JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <S.Panel>
      <S.Waiting>
        <Spinner aria-hidden="true" />
        <S.Heading>
          <S.Title ref={heading} tabIndex={-1} aria-describedby={ABOUT_ID}>
            {title}
          </S.Title>
          <S.Soft id={ABOUT_ID}>{about}</S.Soft>
          {children}
        </S.Heading>
      </S.Waiting>
    </S.Panel>
  );
}
