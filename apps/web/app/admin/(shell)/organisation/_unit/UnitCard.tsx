'use client';

import type { OrgUnit } from '@open-lms/contracts';
import {
  AlertIcon,
  Button,
  ChevronLeftIcon,
  EmptyState,
  InlineCode,
  Lozenge,
  Notice,
  SectionCard,
} from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import { Card } from '../../../_ui/parts';
import { RetryButton } from '../../../_ui/StateActions';
import { BY_HAND } from '../_actions/rules';
import { syncedCopy } from '../_copy/changes';
import {
  BACK,
  CHOOSE,
  KIND_LABELS,
  peopleCount,
  placeOf,
  problemCopy,
  unitCount,
} from '../_copy/org-tree';
import { NarrowOnly, Part, Quiet, Stack } from '../_tree/styles';
import { useOrgTree } from '../_tree/TreeProvider';
import { AddUnit } from './AddUnit';
import { DeleteUnit } from './DeleteUnit';
import type { UnitView } from './load';
import { ManagersSection } from './ManagersSection';
import { MoveUnit } from './MoveUnit';
import { PeopleSection } from './PeopleSection';
import { RenameUnit } from './RenameUnit';
import { Actions, CardTop, Row } from './styles';

interface FactsProps {
  unit: OrgUnit;
  /** Whether the card lists someone who manages the unit. */
  managed: boolean;
}

function Changes({ unit, managed }: FactsProps): JSX.Element {
  const byHand = unit.source === BY_HAND;
  return (
    <>
      <Actions>
        <AddUnit parent={unit} />
        {byHand ? (
          <>
            <RenameUnit unit={unit} />
            <MoveUnit unit={unit} />
            <DeleteUnit unit={unit} managed={managed} />
          </>
        ) : null}
      </Actions>
      {byHand ? null : <Notice tone="info">{syncedCopy(unit)}</Notice>}
    </>
  );
}

function UnitFacts({ unit, managed }: FactsProps): JSX.Element {
  const { canManage } = useOrgTree();
  return (
    <SectionCard title={unit.name} description={placeOf(unit)}>
      <Stack>
        <Row>
          <Lozenge>{KIND_LABELS[unit.kind]}</Lozenge>
          <Quiet>
            {peopleCount(unit.memberCount)} in it · {unitCount(unit.childCount)} under it
          </Quiet>
        </Row>
        {canManage ? <Changes unit={unit} managed={managed} /> : null}
      </Stack>
    </SectionCard>
  );
}

function Problem({ view }: { view: Extract<UnitView, { kind: 'problem' }> }): JSX.Element {
  const { title, body } = problemCopy(view.problem);
  return (
    <Card>
      <EmptyState
        icon={<AlertIcon />}
        title={title}
        body={body}
        action={
          <>
            {view.requestId === null ? null : <InlineCode size="md">{view.requestId}</InlineCode>}
            {view.problem === 'not_found' ? null : <RetryButton />}
          </>
        }
      />
    </Card>
  );
}

/** The way back on a phone, where the card takes the tree's place. It holds the focus there. */
interface CardFrameProps {
  /** What the card is about; a new value is a new card. */
  shown: string;
  label: string;
  children: ReactNode;
}

function CardFrame({ shown, label, children }: CardFrameProps): JSX.Element {
  const { select, focusTree } = useOrgTree();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = top.current?.querySelector('[data-part="back"]');
    if (back && getComputedStyle(back).display !== 'none') {
      top.current?.focus();
    }
  }, [shown]);
  return (
    <CardTop ref={top} role="group" aria-label={label} tabIndex={-1}>
      <Part>
        <NarrowOnly data-part="back">
          <Button
            variant="tertiary"
            size="lg"
            startIcon={<ChevronLeftIcon />}
            onClick={() => {
              select(null);
              focusTree();
            }}
          >
            {BACK}
          </Button>
        </NarrowOnly>
        {children}
      </Part>
    </CardTop>
  );
}

type Managers = Extract<UnitView, { kind: 'unit' }>['managers'];
const anyIn = (managers: Managers): boolean =>
  managers?.ok === true && managers.data.items.length > 0;

interface UnitCardProps {
  view: UnitView;
  /** Whether the viewer may open a person's own page. */
  seesPeople: boolean;
  /** Whether the viewer may place people in a unit and remove them. */
  managesPeople: boolean;
}

/** The chosen unit: where it sits, what can be changed, its people and who manages it. */
export function UnitCard({ view, seesPeople, managesPeople }: UnitCardProps): JSX.Element {
  if (view.kind === 'none') {
    return (
      <Card>
        <EmptyState title={CHOOSE.title} body={CHOOSE.body} />
      </Card>
    );
  }
  if (view.kind === 'problem') {
    return (
      <CardFrame shown={view.problem} label={problemCopy(view.problem).title}>
        <Problem view={view} />
      </CardFrame>
    );
  }
  const { unit, members, managers } = view;
  return (
    <CardFrame shown={unit.id} label={unit.name}>
      <UnitFacts key={`facts ${unit.id}`} unit={unit} managed={anyIn(managers)} />
      <PeopleSection
        key={`people ${unit.id}`}
        unit={unit}
        first={members}
        linked={seesPeople}
        canManage={managesPeople}
      />
      {managers ? (
        <ManagersSection
          key={`managers ${unit.id}`}
          unit={unit}
          first={managers}
          linked={seesPeople}
        />
      ) : null}
    </CardFrame>
  );
}
