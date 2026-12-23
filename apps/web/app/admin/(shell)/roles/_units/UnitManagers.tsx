'use client';

import type { OrgUnit, UnitRoleHolder } from '@open-lms/contracts';
import { ArrowRightIcon, Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { ORGANISATION_PATH } from '../../organisation/_actions/rules';
import { ProblemCard } from '../../people/_list/ListProblem';
import { nameOf } from '../../people/_copy/people';
import type { Viewer } from '../../people/_person/rules';
import { sourcesNote } from '../../people/_copy/roles';
import { UNITS_DESCRIPTION, UNITS_TITLE } from '../_copy/screen';
import * as C from '../_copy/units';
import { UNIT_MANAGERS_ID, type RolesState } from '../_state/address';
import type { UnitView } from '../_state/load-unit';
import { RemoveButton } from '../_screen/RemoveButton';
import { Said } from '../_screen/Said';
import * as S from '../_screen/styles';
import { WhoLine } from '../_screen/WhoLine';
import { GiveManager } from './GiveManager';
import { UnitPicker } from './UnitPicker';
import { useUnitChange, type UnitChanges } from './useUnitChange';

const BY_HAND = 'manual';
const nameOfHolder = (holder: UnitRoleHolder): string =>
  nameOf({ name: holder.displayName, email: holder.email });
const managerSources = (holder: UnitRoleHolder): string[] =>
  holder.roles.filter((grant) => grant.role === 'manager').map((grant) => grant.source);

/** A change on its way or refused. One that was made is said above the list instead. */
function Answer({ changes, userId }: { changes: UnitChanges; userId: string }) {
  const { answer, pending } = changes;
  if (pending === userId) {
    return (
      <Notice tone="info" role="status">
        Saving.
      </Notice>
    );
  }
  return answer?.userId === userId && !answer.done ? (
    <Notice tone="warning" role="alert">
      {answer.text}
    </Notice>
  ) : null;
}

interface ManagerProps {
  unit: OrgUnit;
  holder: UnitRoleHolder;
  changes: UnitChanges;
}

function Manager({ unit, holder, changes }: ManagerProps): JSX.Element {
  const name = nameOfHolder(holder);
  const sources = managerSources(holder);
  const note = sources.includes(BY_HAND) ? sourcesNote(sources) : C.BY_SOURCE_NOTE;
  return (
    <S.Holder>
      <S.HolderTop>
        <WhoLine person={holder} />
        {sources.includes(BY_HAND) ? (
          <RemoveButton
            label={C.removeManager(name, unit.name)}
            loading={changes.pending === holder.id}
            onRemove={() => void changes.run(holder.id, name, 'remove')}
          />
        ) : null}
      </S.HolderTop>
      {note ? <S.Small>{note}</S.Small> : null}
      <Answer changes={changes} userId={holder.id} />
    </S.Holder>
  );
}

interface OneUnitProps {
  view: Extract<UnitView, { kind: 'unit' }>;
  viewer: Viewer;
}

function OneUnit({ view, viewer }: OneUnitProps): JSX.Element {
  const { unit, managers, more } = view;
  const changes = useUnitChange(unit.id);
  const asked = changes.pending ?? changes.answer?.userId ?? null;
  // Someone who has no row, because they are being added, is answered here instead.
  const offList = asked !== null && !managers.some((holder) => holder.id === asked);
  return (
    <S.Stack>
      <Said text={changes.answer?.done ? changes.answer.text : null} />
      <GiveManager unit={unit} managers={managers} viewer={viewer} changes={changes} />
      {offList ? <Answer changes={changes} userId={asked} /> : null}
      {managers.length === 0 ? (
        <S.Small>{C.NO_MANAGERS}</S.Small>
      ) : (
        <S.HolderList aria-label={C.managersCaption(unit.name)}>
          {managers.map((holder) => (
            <Manager key={holder.id} unit={unit} holder={holder} changes={changes} />
          ))}
        </S.HolderList>
      )}
      {more ? <S.Small>{C.MORE_MANAGERS}</S.Small> : null}
    </S.Stack>
  );
}

function Chosen({ view, viewer }: { view: UnitView | null; viewer: Viewer }): JSX.Element {
  if (view === null) {
    return <S.Small>{C.NO_UNIT_CHOSEN}</S.Small>;
  }
  if (view.kind === 'missing') {
    return <Notice tone="warning">{C.UNIT_MISSING}</Notice>;
  }
  return view.kind === 'problem' ? (
    <ProblemCard problem={view.problem} />
  ) : (
    <OneUnit key={view.unit.id} view={view} viewer={viewer} />
  );
}

/** Nothing to pick from yet: say so, and point at where a unit is made. */
function NoUnits(): JSX.Element {
  return (
    <S.Stack>
      <S.Small>{C.NO_UNITS}</S.Small>
      <div>
        <ActionLink href={ORGANISATION_PATH}>
          {C.TO_TEAMS}
          <ArrowRightIcon />
        </ActionLink>
      </div>
    </S.Stack>
  );
}

export interface UnitManagersProps {
  state: RolesState;
  view: UnitView | null;
  viewer: Viewer;
  /** True when the organisation has no unit at all. */
  noUnits?: boolean;
}

/** Pick a unit, then see, give and remove who manages it. */
export function UnitManagers(props: UnitManagersProps): JSX.Element {
  const { state, view, viewer, noUnits = false } = props;
  const chosen = view?.kind === 'unit' ? view.unit : null;
  return (
    <S.LandingCard id={UNIT_MANAGERS_ID} title={UNITS_TITLE} description={UNITS_DESCRIPTION}>
      {noUnits && view === null ? (
        <NoUnits />
      ) : (
        <S.Stack>
          <UnitPicker state={state} chosen={chosen} />
          <Chosen view={view} viewer={viewer} />
        </S.Stack>
      )}
    </S.LandingCard>
  );
}
