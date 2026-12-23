'use client';

import type { JSX } from 'react';
import { ProblemCard } from '../../../_list/ProblemCard';
import { analyticsHref, type AnalyticsState } from './address';
import { TEAMS } from './copy';
import type { TeamsView } from './load';
import { teamBarOf } from './numbers';
import { BarsHead, ProgressBars } from './ProgressBars';
import * as S from './styles';

export interface TeamsPartProps {
  view: TeamsView;
  state: AnalyticsState;
  busy: boolean;
}

/** How far each team is; opening one shows the whole page for that team. Nothing without teams. */
export function TeamsPart({ view, state, busy }: TeamsPartProps): JSX.Element | null {
  if (view.kind === 'problem') {
    return (
      <div role="alert">
        <ProblemCard problem={view.problem} rows="teams" clearHref={analyticsHref(state)} />
      </div>
    );
  }
  if (view.rows.length === 0) {
    return null;
  }
  const bars = view.rows.map(teamBarOf);
  return (
    <S.CoursesCard>
      <BarsHead title={TEAMS.title} bars={bars} />
      <ProgressBars
        label={TEAMS.list}
        bars={bars}
        hrefOf={({ id }) => analyticsHref({ ...state, team: id, after: null })}
        busy={busy}
      />
      {view.more ? <S.Small>{TEAMS.more}</S.Small> : null}
    </S.CoursesCard>
  );
}
