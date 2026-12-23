import 'server-only';
import {
  PeoplePage,
  Person,
  PersonRoleGiven,
  PersonUnitRoleList,
  type NewPersonBody,
  type PersonChangesBody,
  type Role,
} from '@open-lms/contracts';
import { cache } from 'react';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const PEOPLE = '/people';
const one = (id: string): string => `${PEOPLE}/${encodeURIComponent(id)}`;

/** One page of people. `query` is the API's own query string (see the list state). */
export const fetchPeople = (query: string, session?: ApiSession): Promise<ApiResult<PeoplePage>> =>
  callAdminApi({ path: `${PEOPLE}?${query}`, shape: PeoplePage }, session);

export const fetchPerson = (id: string, session?: ApiSession): Promise<ApiResult<Person>> =>
  callAdminApi({ path: one(id), shape: Person }, session);

/** The units a person holds a role over. The API answers only people who manage roles. */
export const fetchPersonUnitRoles = (
  id: string,
  session?: ApiSession,
): Promise<ApiResult<PersonUnitRoleList>> =>
  callAdminApi({ path: `${one(id)}/unit-roles`, shape: PersonUnitRoleList }, session);

/** One person for the current request. React caches it, so a page asks once. */
export const loadPerson = cache((id: string): Promise<ApiResult<Person>> => fetchPerson(id));

export const createPerson = (
  body: NewPersonBody,
  session?: ApiSession,
): Promise<ApiResult<Person>> =>
  callAdminApi({ method: 'POST', path: PEOPLE, body, shape: Person }, session);

export const updatePerson = (
  id: string,
  changes: PersonChangesBody,
  session?: ApiSession,
): Promise<ApiResult<Person>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body: changes, shape: Person }, session);

export const setPersonActive = (
  id: string,
  active: boolean,
  session?: ApiSession,
): Promise<ApiResult<Person>> =>
  callAdminApi(
    { method: 'POST', path: `${one(id)}/${active ? 'reactivate' : 'deactivate'}`, shape: Person },
    session,
  );

/** Gives (`held: true`) or removes an organisation-wide role. */
export const setPersonRole = (
  id: string,
  role: Role,
  held: boolean,
  session?: ApiSession,
): Promise<ApiResult<PersonRoleGiven>> =>
  callAdminApi(
    { method: held ? 'PUT' : 'DELETE', path: `${one(id)}/roles/${role}`, shape: PersonRoleGiven },
    session,
  );
