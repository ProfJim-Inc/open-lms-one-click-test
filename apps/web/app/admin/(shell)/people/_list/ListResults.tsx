'use client';

import { Avatar, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { Card, VisuallyHidden } from '../../../_ui/parts';
import { LAST_ACTIVE, nameOf, STATUS, teamsLine } from '../_copy/people';
import { InvitedWhen } from '../_invite/InvitedWhen';
import { InviteMenu } from '../_invite/InviteMenu';
import type { InviteActions } from '../_invite/useInviteActions';
import { PEOPLE_PATH } from './list-state';
import type { PersonRow } from './load';
import {
  ActivityCell,
  CoursesDone,
  LastActive,
  rolesOf,
  Status,
  Teams,
  type PersonProps,
} from './PersonFacts';
import * as S from './styles';

const CAPTION = 'People';
// Room for an ordinary email under the name, on a tablet too.
const NAME_WIDTH = '38%';
const COURSES_WIDTH = '18%';
// Fits the narrowest content a table is drawn in, a tablet held upright.
const TABLE_MIN_WIDTH = 520;

export const personHref = (id: string): string => `${PEOPLE_PATH}/${id}`;

/** Where there is no room for it on one line, it breaks before the "@" first. */
function Email({ address }: { address: string }): JSX.Element {
  const at = address.lastIndexOf('@');
  return (
    <S.EmailUnderName>
      {address.slice(0, at)}
      <wbr />
      {address.slice(at)}
    </S.EmailUnderName>
  );
}

/** Who it is, in one cell. A person without a name goes by their email, not said twice. */
function Person({ person }: PersonProps): JSX.Element {
  return (
    <S.LeadCell>
      <Avatar name={nameOf(person)} />
      <S.LeadText>
        <S.NameLink href={personHref(person.id)}>{nameOf(person)}</S.NameLink>
        {person.name === null ? null : <Email address={person.email} />}
      </S.LeadText>
    </S.LeadCell>
  );
}

/** The role, and the team under it where the table has no room for a column of teams. */
function RoleCell({ person }: PersonProps): JSX.Element {
  return (
    <>
      {rolesOf(person)}
      <S.TeamUnderRole>
        <Teams person={person} />
      </S.TeamUnderRole>
    </>
  );
}

const COLUMNS: readonly TableColumn<PersonRow>[] = [
  {
    key: 'name',
    header: 'Name',
    width: NAME_WIDTH,
    cell: (person) => <Person person={person} />,
  },
  { key: 'team', header: 'Team', cell: (person) => <Teams person={person} /> },
  {
    key: 'role',
    header: (
      <>
        Role<S.AndTeam> and team</S.AndTeam>
      </>
    ),
    cell: (person) => <RoleCell person={person} />,
  },
  {
    key: 'courses',
    header: 'Courses done',
    width: COURSES_WIDTH,
    cell: ({ learning }) => (learning ? <CoursesDone learning={learning} /> : null),
  },
  {
    key: 'active',
    header: LAST_ACTIVE,
    align: 'end',
    cell: (person) => <ActivityCell person={person} />,
  },
];
// What is left to say of people whose learning the viewer may not see is whether they can sign in.
const WITHOUT_LEARNING = COLUMNS.filter(({ key }) => key !== 'courses').map((column) =>
  column.key === 'active' ? { ...column, header: STATUS } : column,
);

const columnsFor = (people: readonly PersonRow[]): readonly TableColumn<PersonRow>[] =>
  people.some(({ learning }) => learning !== null) ? COLUMNS : WITHOUT_LEARNING;

/** On a phone, where no column says what the day is of. */
function RowActivity({ person }: PersonProps): JSX.Element {
  const { learning } = person;
  if (person.status !== 'active' || learning === null) {
    return <Status person={person} />;
  }
  return (
    <span>
      {learning.lastActive ? <VisuallyHidden>{LAST_ACTIVE} </VisuallyHidden> : null}
      <LastActive learning={learning} />
    </span>
  );
}

/** One person on a phone: who and how recently, their email, then their roles, teams and courses. */
function PersonRowLink({ person }: PersonProps): JSX.Element {
  const { learning, teams } = person;
  return (
    <S.RowLink href={personHref(person.id)}>
      <Avatar name={nameOf(person)} />
      <S.RowText>
        <S.RowTop>
          <S.RowName>{nameOf(person)}</S.RowName>
          <RowActivity person={person} />
        </S.RowTop>
        {person.name === null ? null : <S.RowCut>{person.email}</S.RowCut>}
        <S.SecondLine>
          {rolesOf(person)}
          {teams.names.length > 0 ? ` ·\u00a0${teamsLine(teams)}` : null}
        </S.SecondLine>
        {learning ? (
          <S.RowCourses>
            <CoursesDone learning={learning} alone />
          </S.RowCourses>
        ) : null}
        {person.status === 'invited' ? <InvitedWhen invite={person.invite} /> : null}
      </S.RowText>
    </S.RowLink>
  );
}

interface InviteActionsOfProps {
  person: PersonRow;
  invites: InviteActions;
  touch?: boolean;
}

/** The invite menu, for a person whose invite the viewer may change; nothing for anyone else. */
function InviteActionsOf({ person, invites, touch }: InviteActionsOfProps): JSX.Element | null {
  if (!person.invitable) {
    return null;
  }
  const who = { ...person, invited: person.invite !== null };
  return <InviteMenu person={who} actions={invites} touch={touch} />;
}

export interface ListResultsProps {
  people: readonly PersonRow[];
  /** The next people are on their way; these stay, dimmed. */
  busy: boolean;
  /** Sending an invite again and cancelling it; null for a viewer who may not. */
  invites: InviteActions | null;
}

/** One page of people: a table on a wide screen, a list of cards on a phone. */
export function ListResults({ people, busy, invites }: ListResultsProps): JSX.Element {
  return (
    <>
      <S.PeopleTable>
        <Table
          caption={CAPTION}
          columns={columnsFor(people)}
          rows={people}
          getRowId={(person) => person.id}
          minWidth={TABLE_MIN_WIDTH}
          busy={busy}
          rowActions={
            invites ? (person) => <InviteActionsOf person={person} invites={invites} /> : undefined
          }
        />
      </S.PeopleTable>
      <S.NarrowOnly aria-busy={busy || undefined}>
        <Card>
          <S.Rows aria-label={CAPTION}>
            {people.map((person) => (
              <S.RowItem key={person.id}>
                <S.RowWithActions>
                  <PersonRowLink person={person} />
                  {invites ? <InviteActionsOf person={person} invites={invites} touch /> : null}
                </S.RowWithActions>
              </S.RowItem>
            ))}
          </S.Rows>
        </Card>
      </S.NarrowOnly>
    </>
  );
}
