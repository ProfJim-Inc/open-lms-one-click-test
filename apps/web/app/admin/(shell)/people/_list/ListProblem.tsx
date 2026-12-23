'use client';

import type { JSX } from 'react';
import { ProblemCard as SharedCard } from '../../../_list/ProblemCard';
import type { ListProblem } from '../../../_list/problem';
import { PEOPLE_PATH } from './list-state';

/** Why the people, or one person, could not be shown, with the one useful next step. */
export function ProblemCard({ problem }: { problem: ListProblem }): JSX.Element {
  return <SharedCard problem={problem} rows="people" clearHref={PEOPLE_PATH} />;
}
