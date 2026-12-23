'use client';

import { Button, RemoteSearchSelect, SegmentedTabs } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ListNavigation } from '../../../_list/navigation';
import { EXPORT_PATH, periodOf, type AnalyticsState } from './address';
import * as C from './copy';
import type { TeamPick } from './load';
import { EVERY_TEAM, useTeamPages } from './useTeamPages';
import * as S from './controls-styles';

export interface ControlsProps {
  state: AnalyticsState;
  team: TeamPick | null;
  /** False where there is no team to choose. */
  teams: boolean;
  go: ListNavigation<AnalyticsState>['go'];
}

function TeamFilter({ team, go }: Pick<ControlsProps, 'team' | 'go'>): JSX.Element {
  const loadPage = useTeamPages();
  const choose = (value: string): void => {
    const chosen = value === EVERY_TEAM ? null : value;
    go((asked) => ({ ...asked, team: chosen, after: null }), 'push');
  };
  return (
    <S.TeamField>
      <RemoteSearchSelect
        aria-label={C.TEAM}
        placeholder={C.EVERY_TEAM}
        searchLabel={C.TEAM_SEARCH}
        value={team?.id ?? null}
        valueLabel={team?.name}
        active={team !== null}
        loadPage={loadPage}
        errorText={() => C.TEAMS_FAILED}
        onChange={choose}
      />
    </S.TeamField>
  );
}

// A form, so the browser itself saves the file and the page stays as it is.
function ExportForm({ days, team }: Pick<AnalyticsState, 'days' | 'team'>): JSX.Element {
  return (
    <form action={EXPORT_PATH} method="get">
      <input type="hidden" name="days" value={days} />
      {team === null ? null : <input type="hidden" name="team" value={team} />}
      <Button type="submit" variant="secondary">
        {C.EXPORT}
      </Button>
    </form>
  );
}

/** What the page counts, and the way to take the numbers along. */
export function Controls({ state, team, teams, go }: ControlsProps): JSX.Element {
  return (
    <S.Controls>
      {teams ? <TeamFilter team={team} go={go} /> : null}
      <SegmentedTabs
        aria-label={C.PERIOD}
        variant="segmented"
        activation="manual"
        items={C.PERIODS}
        value={state.days}
        onChange={(value) => go((asked) => ({ ...asked, days: periodOf(value) }), 'push')}
      />
      <ExportForm days={state.days} team={state.team} />
    </S.Controls>
  );
}
