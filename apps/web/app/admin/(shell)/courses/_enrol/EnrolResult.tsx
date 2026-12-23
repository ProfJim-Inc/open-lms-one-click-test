'use client';

import { useEffect, useRef, type JSX } from 'react';
import { doneText, ENROL_COPY as C, outcomeText } from './enrol-copy';
import type { Enrolled } from './rounds';
import * as S from './styles';
import type { Enrolment } from './useEnrolment';

export interface EnrolResultProps {
  results: readonly Enrolled[];
  chosen: Enrolment['chosen'];
}

/** What happened to each person who was chosen. It takes focus, so it is read out at once. */
export function EnrolResult({ results, chosen }: EnrolResultProps): JSX.Element {
  const summary = useRef<HTMLParagraphElement>(null);
  useEffect(() => summary.current?.focus(), []);
  const refused = results.filter(({ outcome }) => outcome !== 'enrolled');
  return (
    <S.Stack>
      <S.Summary ref={summary} tabIndex={-1}>
        {doneText(results.length - refused.length, results.length)}
      </S.Summary>
      {refused.length === 0 ? null : (
        <S.Reasons aria-label={C.resultTitle}>
          {refused.map(({ userId, outcome }) => (
            <li key={userId}>
              {chosen.get(userId)?.name}: {outcomeText(outcome)}
            </li>
          ))}
        </S.Reasons>
      )}
    </S.Stack>
  );
}
