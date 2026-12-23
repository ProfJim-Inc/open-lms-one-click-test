'use client';

import type { Person } from '@open-lms/contracts';
import { Breadcrumbs, EmptyState, Notice, PageHeader, SearchIcon } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { ActionLink, Card, PageStack, ShellLink } from '../../../_ui/parts';
import { nameOf, PEOPLE_TITLE } from '../_copy/people';
import { READ_ONLY, REASON_COPY, STALE } from '../_copy/reasons';
import { ProblemCard } from '../_list/ListProblem';
import { InviteSection } from '../_invite/InviteSection';
import { PEOPLE_PATH } from '../_list/list-state';
import { AccountSection } from './AccountSection';
import { DetailsSection } from './DetailsSection';
import { GroupsSection } from './GroupsSection';
import type { PersonView } from './load';
import type { PersonGroupsView } from './person-groups';
import { RolesSection } from './RolesSection';
import { abilitiesFor, canChangeInvite, type Abilities, type Viewer } from './rules';
import * as S from './styles';
import type { TeamRolesView } from './team-roles';
import { useAddedMark } from './useAddedMark';
import { usePersonChanges } from './usePersonChanges';

const GONE = 'This person no longer exists';
const ADDED =
  'Added. No invite has been sent yet: send one from the Invite card below. They sign in with this email address, and their account is matched to it the first time they sign in.';

function Trail({ current }: { current: string }): JSX.Element {
  return (
    <Breadcrumbs
      linkComponent={ShellLink}
      items={[{ label: PEOPLE_TITLE, href: PEOPLE_PATH }, { label: current }]}
    />
  );
}

/** Nobody at this address, or the person was removed while the page was open. */
function Missing({ title }: { title: string }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title={title} breadcrumbs={<Trail current="Person" />} />
      <Card>
        <EmptyState
          icon={<SearchIcon />}
          title="Nobody is at this address"
          body="They may have been removed, or the link may be mistyped."
          action={<ActionLink href={PEOPLE_PATH}>Back to people</ActionLink>}
        />
      </Card>
    </PageStack>
  );
}

function accessNote({ canEdit, canManageRoles, locked }: Abilities): string | null {
  if (locked) {
    return REASON_COPY[locked];
  }
  return canEdit || canManageRoles ? null : READ_ONLY;
}

interface OnePersonProps {
  person: Person;
  viewer: Viewer;
  added: boolean;
  teamRoles?: TeamRolesView | null;
  groups?: PersonGroupsView | null;
}

function OnePerson(props: OnePersonProps): JSX.Element {
  const { person, viewer, added, teamRoles, groups } = props;
  const changes = usePersonChanges(person);
  const abilities = abilitiesFor(viewer, person);
  const name = nameOf({ name: person.displayName, email: person.email });
  const note = accessNote(abilities);
  useAddedMark(added);
  if (changes.outcome?.result.kind === 'gone') {
    return <Missing title={GONE} />;
  }
  return (
    <PageStack>
      <PageHeader
        title={<S.Title>{name}</S.Title>}
        description={person.displayName === null ? undefined : <S.Title>{person.email}</S.Title>}
        breadcrumbs={<Trail current={name} />}
      />
      {added ? <Notice tone="info">{ADDED}</Notice> : null}
      {changes.stale ? (
        <Notice tone="warning" role="alert">
          {STALE}
        </Notice>
      ) : null}
      {note ? <Notice tone="neutral">{note}</Notice> : null}
      <DetailsSection person={person} canEdit={abilities.canEdit} changes={changes} />
      <RolesSection
        person={person}
        viewer={viewer}
        canManage={abilities.canManageRoles}
        changes={changes}
        teamRoles={teamRoles}
      />
      {groups ? <GroupsSection view={groups} /> : null}
      <InviteSection person={person} canManage={canChangeInvite(viewer, person)} />
      <AccountSection person={person} abilities={abilities} changes={changes} />
    </PageStack>
  );
}

export interface PersonScreenProps {
  view: PersonView;
  /** Who is looking, from `/me`. It only decides what is offered; the API decides what is done. */
  viewer: Viewer;
  /** The address says this person was just added. */
  added: boolean;
  /** The roles the person holds over teams; null or left out when the viewer may not see them. */
  teamRoles?: TeamRolesView | null;
  /** The groups the person is in; null or left out when groups are closed to the viewer. */
  groups?: PersonGroupsView | null;
}

/** One person's page: the person, or why there is none to show. */
export function PersonScreen(props: PersonScreenProps): JSX.Element {
  const { view, viewer, added, teamRoles, groups } = props;
  // A person this page has shown and now cannot find was removed while it was open.
  const [shown, setShown] = useState(view.kind === 'person');
  if (view.kind === 'person' && !shown) {
    setShown(true);
  }
  if (view.kind === 'missing') {
    return <Missing title={shown ? GONE : 'This person does not exist'} />;
  }
  if (view.kind === 'problem') {
    return (
      <PageStack>
        <PageHeader title="Person" breadcrumbs={<Trail current="Person" />} />
        <ProblemCard problem={view.problem} />
      </PageStack>
    );
  }
  const shared = { viewer, added, teamRoles, groups };
  return <OnePerson person={view.person} {...shared} />;
}
