'use client';

import { PageHeader, useShellLayout } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack } from '../../../_ui/parts';
import type { Viewer } from '../../people/_person/rules';
import * as C from '../_copy/screen';
import type { RolesView } from '../_state/load';
import { UnitManagers } from '../_units/UnitManagers';
import { HoldersCard } from './HoldersCard';
import { PermissionTable, RoleFacts } from './Overview';
import * as S from './styles';

export interface RolesScreenProps {
  view: RolesView;
  viewer: Viewer;
}

/** The roles page: the design's table and facts, then who holds each role and how to change it. */
export function RolesScreen({ view, viewer }: RolesScreenProps): JSX.Element {
  // The phone's bar already names the section.
  const onPhone = useShellLayout() === 'phone';
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={onPhone ? undefined : <S.Eyebrow>{C.EYEBROW}</S.Eyebrow>}
        title={C.TITLE}
      />
      <S.Page>
        <PermissionTable counts={view.counts} learners={view.learners} />
        <RoleFacts />
        <HoldersCard state={view.state} counts={view.counts} view={view.holders} viewer={viewer} />
        <UnitManagers state={view.state} view={view.unit} viewer={viewer} noUnits={view.noUnits} />
      </S.Page>
    </PageStack>
  );
}
