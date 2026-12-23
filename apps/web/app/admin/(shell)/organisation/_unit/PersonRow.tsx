'use client';

import { Lozenge } from '@open-lms/maker-ui';
import type { JSX, ReactNode } from 'react';
import { NameLink } from '../../../_list/styles';
import { STATUS_COPY, statusNote } from '../../people/_copy/people';
import { personName } from '../_copy/people';
import { Quiet } from '../_tree/styles';
import { PersonItem, PersonName, Row, RowEnd } from './styles';

interface PersonRowProps {
  person: {
    id: string;
    displayName: string | null;
    email: string;
    status: keyof typeof STATUS_COPY;
  };
  /** Whether the viewer may open the person's own page. */
  linked: boolean;
  /** Lines about their place here, each left out when null. */
  notes: readonly (string | null)[];
  /** What can be done with their place here, at the end of the row. */
  action?: ReactNode;
}

/** One person of a unit, or one of its managers. */
export function PersonRow({ person, linked, notes, action }: PersonRowProps): JSX.Element {
  const name = personName(person);
  const status = STATUS_COPY[person.status];
  const lines = [statusNote(person.status), ...notes];
  return (
    // Takes the focus when it is the first row "show more" brought and nothing in it can.
    <PersonItem tabIndex={-1}>
      <Row>
        {linked ? (
          <NameLink href={`/admin/people/${person.id}`}>{name}</NameLink>
        ) : (
          <PersonName>{name}</PersonName>
        )}
        {person.status === 'active' ? null : <Lozenge tone={status.tone}>{status.label}</Lozenge>}
        {action ? <RowEnd>{action}</RowEnd> : null}
      </Row>
      {person.displayName === null ? null : <Quiet>{person.email}</Quiet>}
      {lines.map((note) => (note === null ? null : <Quiet key={note}>{note}</Quiet>))}
    </PersonItem>
  );
}
