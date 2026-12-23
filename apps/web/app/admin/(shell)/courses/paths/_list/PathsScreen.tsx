'use client';

import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { PageStack } from '../../../../_ui/parts';
import { AnalyticsNav } from '../../../analytics/_sections/AnalyticsNav';
import type { AreaName } from '../../_list/areas';
import { SectionNav } from '../../_sections/SectionNav';
import { PATHS_COPY as C } from '../_copy/paths';
import { NewPathButton } from '../_form/PathDialog';
import { PATH_REPORTS_PATH, PATHS_PATH } from './list-state';
import type { PathsView } from './load';
import { PathsList } from './PathsList';

export interface PathsScreenProps {
  view: PathsView;
  /** `progress` is the same list for someone who reads how people are doing. */
  area?: AreaName;
  refusedSearch?: boolean;
}

/** The Learning paths half of Courses or Analytics: its heading, then the list. */
export function PathsScreen(props: PathsScreenProps): JSX.Element {
  const { view, area = 'library', refusedSearch = false } = props;
  const isLibrary = area === 'library';
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={isLibrary ? <SectionNav current="paths" /> : <AnalyticsNav current="paths" />}
        title={C.title}
        description={isLibrary ? C.intro : C.reportIntro}
        actions={isLibrary ? <NewPathButton /> : undefined}
      />
      {view.kind === 'problem' ? (
        <ProblemCard
          problem={view.problem}
          rows={C.rows}
          clearHref={isLibrary ? PATHS_PATH : PATH_REPORTS_PATH}
        />
      ) : (
        <PathsList view={view} area={area} refusedSearch={refusedSearch} />
      )}
    </PageStack>
  );
}
