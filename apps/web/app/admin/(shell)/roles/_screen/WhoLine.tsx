'use client';

import type { Person } from '@open-lms/contracts';
import { Avatar, Lozenge } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { nameOf, STATUS_COPY, statusNote } from '../../people/_copy/people';
import { PersonLink } from '../../people/_pick/PersonLink';
import * as S from './styles';

type Listed = Pick<Person, 'id' | 'displayName' | 'email' | 'status'>;

/** A holder's name, which opens the person, their email, and their status unless it is active. */
export function WhoLine({ person }: { person: Listed }): JSX.Element {
  const { id, displayName, email } = person;
  const name = nameOf({ name: displayName, email });
  const status = STATUS_COPY[person.status];
  const note = statusNote(person.status);
  return (
    <S.Who>
      <Avatar name={name} />
      <S.WhoText>
        <S.NameLine>
          <PersonLink id={id} name={name} />
          {person.status === 'active' ? null : <Lozenge tone={status.tone}>{status.label}</Lozenge>}
        </S.NameLine>
        {displayName === null ? null : <S.Email>{email}</S.Email>}
        {note === null ? null : <S.Small>{note}</S.Small>}
      </S.WhoText>
    </S.Who>
  );
}
