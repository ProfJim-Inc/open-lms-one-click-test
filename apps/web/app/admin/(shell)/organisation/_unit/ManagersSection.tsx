'use client';

import type { OrgUnit, UnitRoleHolder, UnitRoleHolderList } from '@open-lms/contracts';
import { ArrowRightIcon, SectionCard } from '@open-lms/maker-ui';
import { useRef, type JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { unitManagersHref } from '../../roles/_state/address';
import { givenBy, holderRoles, MANAGERS_COPY } from '../_copy/people';
import type { Answer } from '../_data/answer';
import { usePages } from '../_data/usePages';
import { ListEnd } from '../_parts/ListEnd';
import { Quiet, Stack } from '../_tree/styles';
import { PersonRow } from './PersonRow';
import { People } from './styles';

interface ManagersSectionProps {
  unit: OrgUnit;
  first: Answer<UnitRoleHolderList>;
  linked: boolean;
}

/** Who holds a role over exactly this unit, and the way to where that is changed. */
export function ManagersSection({ unit, first, linked }: ManagersSectionProps): JSX.Element {
  const holders = usePages<UnitRoleHolder>({ view: 'managers', id: unit.id }, first);
  const { items } = holders;
  const list = useRef<HTMLUListElement>(null);
  return (
    <SectionCard title={MANAGERS_COPY.title} description={MANAGERS_COPY.hint} headingLevel={3}>
      <Stack>
        <People ref={list} aria-label={MANAGERS_COPY.list}>
          {items.map((holder) => (
            <PersonRow
              key={holder.id}
              person={holder}
              linked={linked}
              notes={[holderRoles(holder), givenBy(holder.roles.map((role) => role.source))]}
            />
          ))}
        </People>
        {holders.status === 'loaded' && items.length === 0 ? (
          <Quiet>{MANAGERS_COPY.empty}</Quiet>
        ) : null}
        <ListEnd pages={holders} moreLabel={MANAGERS_COPY.more} list={list} />
        <div>
          <ActionLink href={unitManagersHref(unit.id)}>
            {MANAGERS_COPY.change}
            <ArrowRightIcon />
          </ActionLink>
        </div>
      </Stack>
    </SectionCard>
  );
}
