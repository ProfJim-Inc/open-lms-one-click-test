'use client';

import { EmptyState, SectionCard, UsersIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as C from '../_copy/mappings';
import type { MappingsView } from '../_state/load';
import { AddButton } from './AddButton';
import { ChangeNotice } from './ChangeNotice';
import { MappingFormDialog } from './MappingFormDialog';
import { MappingList, type MappingAsk } from './MappingList';
import { Problem } from './Problem';
import { RemoveMapping } from './RemoveMapping';
import * as S from './styles';
import { useAsk } from './useAsk';
import { useChanges } from './useChanges';

interface BodyProps {
  view: MappingsView;
  busy: boolean;
  onAsk: (ask: MappingAsk) => void;
}

function Body({ view: { rows, roles }, busy, onAsk }: BodyProps): JSX.Element {
  if (rows.kind === 'problem') {
    return <Problem problem={rows.problem} rows={C.ROWS} />;
  }
  return rows.items.length > 0 ? (
    <MappingList rows={rows.items} roles={roles} busy={busy} onAsk={onAsk} />
  ) : (
    <EmptyState icon={<UsersIcon />} {...C.EMPTY} />
  );
}

/** Which sign-in groups give which role: the list, and the ways to change it. */
export function MappingsCard({ view }: { view: MappingsView }): JSX.Element {
  const changes = useChanges();
  const { asked, open, times, ask, close } = useAsk<MappingAsk>();
  const { rows, roles } = view;
  const removing = asked?.kind === 'remove';
  return (
    <SectionCard
      title={C.TITLE}
      description={C.LEAD}
      actions={
        rows.kind === 'list' ? (
          <AddButton label={C.ADD.open} onClick={() => ask({ kind: 'add' })} />
        ) : null
      }
    >
      <S.Stack>
        <ChangeNotice changes={changes} shown={rows} />
        <Body view={view} busy={changes.pending} onAsk={ask} />
      </S.Stack>
      {/* A new form each time, so nothing typed before is left in it. */}
      <MappingFormDialog
        key={times}
        open={open && !removing}
        row={asked?.kind === 'change' ? asked.row : null}
        roles={roles}
        changes={changes}
        onClose={close}
      />
      <RemoveMapping
        open={open && removing}
        row={removing ? asked.row : null}
        changes={changes}
        onClose={close}
      />
    </SectionCard>
  );
}
