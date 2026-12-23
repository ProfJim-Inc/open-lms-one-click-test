'use client';

import Card from '@mui/material/Card';
import type { Role } from '@open-lms/contracts';
import { ChevronDownIcon } from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import { roleLabel } from '../../people/_copy/roles';
import { MATRIX, MATRIX_ROLES, type Level, type MatrixRow } from '../_copy/matrix';
import * as C from '../_copy/screen';
import type { RoleCount } from '../_state/load';
import { Held } from './Held';
import * as S from './RoleCards.styles';

interface RoleCardProps {
  name: string;
  /** "2 people", or "Everyone" when those who can learn could not be counted. */
  who: string;
  levelOf: (row: MatrixRow) => Level;
}

/** One role, closed at first: its name, how many hold it and how much it may do. */
function RoleCard({ name, who, levelOf }: RoleCardProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const can = MATRIX.filter((row) => levelOf(row) !== 'none').length;
  return (
    <Card component="li">
      <S.Heading>
        <S.Toggle
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen(!open)}
        >
          <S.Name>{name}</S.Name>
          <S.Facts>{[who, C.canDo(can, MATRIX.length)].filter(Boolean).join(', ')}</S.Facts>
          <S.Turn aria-hidden="true">
            <ChevronDownIcon size={20} />
          </S.Turn>
        </S.Toggle>
      </S.Heading>
      <S.Allowed id={panel} hidden={!open} aria-label={C.allowedLabel(name)}>
        {MATRIX.map((row) => (
          <li key={row.label}>
            <span>{row.label}</span>
            <Held level={levelOf(row)} inWords />
          </li>
        ))}
      </S.Allowed>
    </Card>
  );
}

const learnerLevel = (row: MatrixRow): Level => (row.everyone ? 'all' : 'none');
const whoHas = (counts: readonly RoleCount[], role: Role): string =>
  C.countText(counts.find((entry) => entry.role === role));

export interface RoleCardsProps {
  counts: readonly RoleCount[];
  learners: number | null;
}

/** The table turned round for a narrow page: a card per role in place of a column. */
export function RoleCards({ counts, learners }: RoleCardsProps): JSX.Element {
  return (
    <S.Cards aria-label={C.TITLE}>
      <RoleCard name={C.LEARNER} who={C.learnerText(learners)} levelOf={learnerLevel} />
      {MATRIX_ROLES.map((role) => (
        <RoleCard
          key={role}
          name={roleLabel(role)}
          who={whoHas(counts, role)}
          levelOf={(row) => row.cells[role]}
        />
      ))}
    </S.Cards>
  );
}
