'use client';

import type { AuditEvent, AuditParty } from '@open-lms/contracts';
import { Avatar, Lozenge } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PersonLink } from '../../../people/_pick/PersonLink';
import { detailLines, type UnitNames } from '../_copy/details';
import { hasPage, partyKind, partyName, partyStatus } from '../_copy/party';
import * as S from './styles';

/** Who made a change, or what it was made to: the name today, what it is, and how it stands. */
export function PartyName({ party }: { party: AuditParty | null }): JSX.Element {
  const name = partyName(party);
  const kind = partyKind(party);
  const status = partyStatus(party);
  return (
    <S.Party>
      {hasPage(party) ? <PersonLink id={party.id} name={name} /> : <S.Name>{name}</S.Name>}
      {kind ? <S.Small as="span">{kind}</S.Small> : null}
      {status ? <Lozenge tone={status.tone}>{status.label}</Lozenge> : null}
    </S.Party>
  );
}

/** Who made a change, with their initials when it is a person with a name. */
export function Actor({ party }: { party: AuditParty | null }): JSX.Element {
  const person = party?.type === 'person' && party.name !== null;
  return (
    <S.Lead>
      {person ? <Avatar name={partyName(party)} /> : null}
      <PartyName party={party} />
    </S.Lead>
  );
}

export interface DetailsProps {
  record: AuditEvent;
  units: UnitNames;
}

export function Details({ record, units }: DetailsProps): JSX.Element {
  return (
    <>
      {detailLines(record, units).map((line) => (
        <S.Small key={line}>{line}</S.Small>
      ))}
    </>
  );
}
