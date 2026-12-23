'use client';

import { ROLES, type Person, type Role } from '@open-lms/contracts';
import { ConfirmDialog, SectionCard, Switch } from '@open-lms/maker-ui';
import { useState, type JSX, type ReactNode } from 'react';
import { nameOf } from '../_copy/people';
import { ROLE_BLOCK_COPY } from '../_copy/reasons';
import {
  describeRole,
  giveRoleMessage,
  LEARNER,
  LEARNER_ALLOWS,
  roleLabel,
  sourcesNote,
} from '../_copy/roles';
import { ActionMessage, placeOf } from './ActionMessage';
import { roleBlocked, type RoleBlock, type Viewer } from './rules';
import * as S from './styles';
import { TeamRoles } from './TeamRoles';
import type { TeamRolesView } from './team-roles';
import type { PersonChanges } from './usePersonChanges';

const DESCRIPTION = 'Roles that apply across the whole organisation.';

const sourcesOf = (person: Person, role: string): readonly string[] =>
  person.roles.find((held) => held.role === role)?.sources ?? [];
const unknownRoles = (person: Person): string[] =>
  person.roles.map((held) => held.role).filter((name) => !ROLES.some((role) => role === name));

/** A role the person holds, as text: for a viewer who may not change it, or a role this build does not know. */
function HeldRole({ person, role }: { person: Person; role: string }): JSX.Element {
  const note = sourcesNote(sourcesOf(person, role));
  return (
    <S.RoleItem>
      <S.RoleName>{roleLabel(role)}</S.RoleName>
      <S.Small>{describeRole(role)}</S.Small>
      {note ? <S.Small>{note}</S.Small> : null}
    </S.RoleItem>
  );
}

interface RoleRowProps {
  person: Person;
  viewer: Viewer;
  role: Role;
  changes: PersonChanges;
  onGive: (role: Role) => void;
}

/** Why the switch is off, or what else gives the role. */
function noteFor(person: Person, role: Role, block: RoleBlock | null): string | null {
  // Where a synced role came from says more than that it is not given by hand.
  return block === null || block === 'not_by_hand'
    ? sourcesNote(sourcesOf(person, role))
    : ROLE_BLOCK_COPY[block];
}

/** What the role allows, then why its switch is off or where else the role comes from. */
function describedWith(role: Role, note: string | null): ReactNode {
  return (
    <>
      {describeRole(role)}
      {note ? <S.SwitchNote>{note}</S.SwitchNote> : null}
    </>
  );
}

function RoleRow({ person, viewer, role, changes, onGive }: RoleRowProps): JSX.Element {
  const held = sourcesOf(person, role).length > 0;
  const block = roleBlocked(viewer, person, role);
  const note = noteFor(person, role, block);
  const toggle = (on: boolean): void => {
    // Still focusable while another change is on its way, so the keyboard does not lose its place.
    if (changes.pending !== null) {
      return;
    }
    if (on) {
      onGive(role);
    } else {
      void changes.run({ kind: 'remove_role', role });
    }
  };
  return (
    <S.RoleItem>
      <Switch
        label={roleLabel(role)}
        description={describedWith(role, note)}
        checked={held}
        disabled={block !== null}
        aria-disabled={changes.pending !== null || undefined}
        onChange={toggle}
      />
      <ActionMessage changes={changes} place={`role:${role}`} />
    </S.RoleItem>
  );
}

interface GiveDialogProps {
  person: Person;
  /** The role being asked about; kept while the dialog closes so its words do not change. */
  role: Role | null;
  open: boolean;
  changes: PersonChanges;
  onClose: () => void;
}

/** Giving a role widens what a person may do, so it is confirmed. Removing one is not. */
function GiveDialog({ person, role, open, changes, onClose }: GiveDialogProps): JSX.Element | null {
  if (role === null) {
    return null;
  }
  const give = async (): Promise<void> => {
    await changes.run({ kind: 'give_role', role });
    onClose();
  };
  return (
    <ConfirmDialog
      open={open}
      title={`Give ${nameOf({ name: person.displayName, email: person.email })} the ${roleLabel(role)} role?`}
      message={giveRoleMessage(role)}
      confirmLabel="Give role"
      loading={changes.pending !== null}
      onClose={onClose}
      onConfirm={() => void give()}
    />
  );
}

export interface RolesSectionProps {
  person: Person;
  viewer: Viewer;
  /** From `/me` and what is known of the person; the API decides in the end. */
  canManage: boolean;
  changes: PersonChanges;
  /** The roles held over teams; left out for a viewer who may not see them. */
  teamRoles?: TeamRolesView | null;
}

/**
 * The answer to the last role change, for a page that no longer shows role switches: the refusal
 * that took them away is still the thing to read.
 */
function LastRoleAnswer({ changes }: { changes: PersonChanges }): JSX.Element | null {
  const action = changes.outcome?.action;
  return action?.kind === 'give_role' || action?.kind === 'remove_role' ? (
    <ActionMessage changes={changes} place={placeOf(action)} />
  ) : null;
}

/** With no stored role a person is a learner, said the way a held role is. */
function LearnerRole(): JSX.Element {
  return (
    <S.RoleItem>
      <S.RoleName>{LEARNER}</S.RoleName>
      <S.Small>{LEARNER_ALLOWS}</S.Small>
    </S.RoleItem>
  );
}

function ReadOnlyRoles({ person }: { person: Person }): JSX.Element {
  return (
    <S.RoleList aria-label="Roles">
      {person.roles.length === 0 ? <LearnerRole /> : null}
      {person.roles.map(({ role }) => (
        <HeldRole key={role} person={person} role={role} />
      ))}
    </S.RoleList>
  );
}

/** The person's organisation-wide roles: a switch each for a viewer who may manage roles. */
export function RolesSection(props: RolesSectionProps): JSX.Element {
  const { person, changes } = props;
  return (
    <SectionCard title="Roles" description={DESCRIPTION}>
      {props.canManage ? (
        <ManagedRoles {...props} />
      ) : (
        <S.Stack>
          <ReadOnlyRoles person={person} />
          <LastRoleAnswer changes={changes} />
        </S.Stack>
      )}
      {props.teamRoles ? <TeamRoles view={props.teamRoles} /> : null}
    </SectionCard>
  );
}

function ManagedRoles({ person, viewer, changes }: RolesSectionProps): JSX.Element {
  const [asked, setAsked] = useState<{ role: Role | null; open: boolean }>({
    role: null,
    open: false,
  });
  return (
    <>
      <S.RoleList aria-label="Roles">
        {ROLES.map((role) => (
          <RoleRow
            key={role}
            person={person}
            viewer={viewer}
            role={role}
            changes={changes}
            onGive={(wanted) => setAsked({ role: wanted, open: true })}
          />
        ))}
        {unknownRoles(person).map((role) => (
          <HeldRole key={role} person={person} role={role} />
        ))}
      </S.RoleList>
      <GiveDialog
        person={person}
        role={asked.role}
        open={asked.open}
        changes={changes}
        onClose={() => setAsked((current) => ({ ...current, open: false }))}
      />
    </>
  );
}
