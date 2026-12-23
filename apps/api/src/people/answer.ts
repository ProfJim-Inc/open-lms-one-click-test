import { type Person } from '@open-lms/contracts';
import { type Outcome, type PeopleActor, type PersonRecord, type Refusal } from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';

export function toPerson(record: PersonRecord): Person {
  return {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    status: record.status,
    hasSignedIn: record.hasSignedIn,
    source: record.source,
    roles: record.roles,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    deactivatedAt: record.deactivatedAt?.toISOString() ?? null,
    invite: null,
  };
}

export const NO_SUCH_PERSON = 'There is no such person';
/** Said wherever a role is refused to a deactivated person: across the organisation or over a unit. */
export const PERSON_DEACTIVATED = 'This person is deactivated';
const forbidden = (message: string) => () => new ApiError('forbidden', message);
const conflict = (message: string) => () => new ApiError('conflict', message);

// What the caller is told. No message names a person, an email or another organisation.
const REFUSALS: Record<Refusal, () => ApiError> = {
  not_found: () => new ApiError('not_found', NO_SUCH_PERSON),
  not_allowed: forbidden('You are not allowed to do this'),
  above_actor: forbidden('You cannot change a person who may do more than you'),
  role_above_actor: forbidden('You cannot give or remove a role that allows more than you may do'),
  deactivated: conflict(PERSON_DEACTIVATED),
  self: forbidden('You cannot deactivate yourself'),
  own_admin_role: forbidden('You cannot remove your own last role that manages roles'),
  last_holder: conflict('The organisation must keep at least one active IT admin'),
  email_taken: conflict('A person with this email already exists'),
  email_fixed: conflict('This person has signed in, so their email can no longer be changed here'),
  name_from_directory: conflict(
    "Your name comes from your organization's directory, so it can only be changed there",
  ),
};

export const refusalOf = (reason: Refusal): ApiError => REFUSALS[reason]();

export function personOr(outcome: Outcome): Person {
  if (!outcome.ok) {
    throw refusalOf(outcome.refused);
  }
  return toPerson(outcome.person);
}

export const actorOf = (principal: Principal, requestId: string): PeopleActor => ({
  id: principal.id,
  organisationId: principal.organisationId,
  requestId,
});
