'use client';

import { Notice, PageHeader, useShellLayout } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { useListNavigation } from '../../../_list/navigation';
import { useCleanAddress } from '../../../_list/paging';
import { PageStack } from '../../../_ui/parts';
import { AnalyticsNav } from '../_sections/AnalyticsNav';
import { analyticsHref } from './address';
import { Controls } from './Controls';
import * as C from './copy';
import { CoursesPart } from './CoursesPart';
import { FiguresRow } from './FiguresRow';
import type { AnalyticsView, FiguresView, TeamPick } from './load';
import * as S from './styles';
import { TeamsPart } from './TeamsPart';

/** The team chosen. Its name comes with the figures, so without them it has a plain one. */
function teamOf({ state, figures }: AnalyticsView): TeamPick | null {
  if (figures.kind === 'figures') {
    return figures.summary.unit;
  }
  return state.team === null ? null : { id: state.team, name: C.CHOSEN_TEAM };
}

function introOf(view: FiguresView): string | undefined {
  if (view.kind === 'problem') {
    return undefined;
  }
  const { unit, covers } = view.summary;
  if (unit !== null) {
    return C.forTeam(unit.name);
  }
  return covers.units === 'all' ? C.FOR_EVERYONE : C.FOR_TEAMS;
}

// One reason is enough when nothing could be read.
const nothingRead = ({ figures, teams, courses }: AnalyticsView): boolean =>
  [figures, teams, courses].every((part) => part === null || part.kind === 'problem');

const hasTeams = ({ state, teams }: AnalyticsView): boolean =>
  state.team !== null || teams.kind === 'problem' || teams.rows.length > 0;

interface NoticesProps {
  view: AnalyticsView;
  exportFailed: boolean;
}

function Notices({ view, exportFailed }: NoticesProps): JSX.Element | null {
  useCleanAddress(view.teamGone || exportFailed, analyticsHref(view.state));
  if (!view.teamGone && !exportFailed) {
    return null;
  }
  return (
    <Notice tone="warning" role="status">
      {exportFailed ? C.NOTICES.exportFailed : C.NOTICES.teamGone}
    </Notice>
  );
}

export interface AnalyticsScreenProps {
  view: AnalyticsView;
  refusedSearch?: boolean;
  /** The file asked for could not be made, so the browser was sent back here. */
  exportFailed?: boolean;
}

/** The analytics page: learning over a period, then how far each team and each course is. */
export function AnalyticsScreen({
  view,
  refusedSearch = false,
  exportFailed = false,
}: AnalyticsScreenProps): JSX.Element {
  const { state, figures, teams, courses } = view;
  const { pending, go } = useListNavigation(state, analyticsHref);
  // The phone's bar already names the section.
  const onPhone = useShellLayout() === 'phone';
  const nothing = nothingRead(view);
  const controls = { state, team: teamOf(view), teams: hasTeams(view), go };
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={
          <>
            {onPhone ? null : <S.Eyebrow>{C.EYEBROW}</S.Eyebrow>}
            <AnalyticsNav current="overview" />
          </>
        }
        title={C.TITLE}
        description={introOf(figures)}
        actions={nothing ? undefined : <Controls {...controls} />}
      />
      <Notices view={view} exportFailed={exportFailed} />
      <S.Page>
        <FiguresRow view={figures} days={state.days} busy={pending} />
        {nothing ? null : <TeamsPart view={teams} state={state} busy={pending} />}
        {courses === null || nothing ? null : (
          <CoursesPart view={courses} refusedSearch={refusedSearch} nav={{ pending, go }} />
        )}
      </S.Page>
    </PageStack>
  );
}
