'use client';

import { Lozenge } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { useIsClient } from '../../settings/audit-log/_screen/useIsClient';
import {
  COURSES_DONE,
  NO_COURSES,
  NO_TEAM,
  NOT_STARTED,
  STATUS_COPY,
  teamsLine,
} from '../_copy/people';
import { LEARNER, roleLabel } from '../_copy/roles';
import { InvitedWhen } from '../_invite/InvitedWhen';
import { lastActiveDay } from './last-active';
import type { Learning, PersonRow } from './load';
import * as S from './styles';

export interface PersonProps {
  person: PersonRow;
}

/** The roles a person holds; with none stored they are a learner, as everyone is. */
export const rolesOf = (person: PersonRow): string =>
  person.roles.length > 0 ? person.roles.map(roleLabel).join(', ') : LEARNER;

/** In a table. On a phone they follow the roles on one line. */
export function Teams({ person }: PersonProps): JSX.Element {
  return person.teams.names.length > 0 ? (
    <S.TeamNames>{teamsLine(person.teams)}</S.TeamNames>
  ) : (
    <S.Muted>{NO_TEAM}</S.Muted>
  );
}

interface LearningProps {
  learning: Learning;
}

interface CoursesDoneProps extends LearningProps {
  /** Beside nothing that says what is counted, so a screen reader is told. */
  alone?: boolean;
}

/** How many of their courses are done, as a bar and in words. */
export function CoursesDone({ learning, alone }: CoursesDoneProps): JSX.Element {
  const { done, given } = learning;
  if (given === 0) {
    return <S.Muted>{NO_COURSES}</S.Muted>;
  }
  return (
    <S.Share>
      <S.ShareBar value={done / given} />
      <S.ShareText>
        {done} of {given}
        {alone ? <VisuallyHidden> {COURSES_DONE}</VisuallyHidden> : null}
      </S.ShareText>
    </S.Share>
  );
}

/** The day they last learned, on the reader's own calendar once the browser has drawn it. */
export function LastActive({ learning }: LearningProps): JSX.Element {
  const isClient = useIsClient();
  if (learning.lastActive === null) {
    return <S.Day>{NOT_STARTED}</S.Day>;
  }
  const { at, day } = learning.lastActive;
  return (
    <S.Day>
      <time dateTime={at}>{isClient ? lastActiveDay(at, new Date(), 'reader') : day}</time>
    </S.Day>
  );
}

/** The status, where it says more than a day would: someone still invited, or turned off. */
export function Status({ person }: PersonProps): JSX.Element {
  const { label, tone } = STATUS_COPY[person.status];
  return <Lozenge tone={tone}>{label}</Lozenge>;
}

/** The end of a table row: when they last learned or, for who cannot learn now, why not. */
export function ActivityCell({ person }: PersonProps): JSX.Element {
  const { learning } = person;
  if (person.status === 'active' && learning !== null) {
    return <LastActive learning={learning} />;
  }
  return (
    <S.StatusStack>
      <Status person={person} />
      {person.status === 'invited' ? <InvitedWhen invite={person.invite} /> : null}
      {learning?.lastActive ? <LastActive learning={learning} /> : null}
    </S.StatusStack>
  );
}
