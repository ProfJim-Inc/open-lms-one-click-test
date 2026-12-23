import {
  NewPersonBody,
  NO_ROLE,
  PeoplePage,
  PeopleQuery,
  Person,
  PersonChangesBody,
  PersonParams,
} from '@open-lms/contracts';
import { createPerson, findPerson, listPeople, updatePerson, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { overUnits, type Api } from '../http/route.js';
import { listedPeople } from '../people/listed.js';
import { inviteSetup } from '../invites/setup.js';
import { shownPeople, shownPerson } from '../invites/shown.js';
import { actorOf, NO_SUCH_PERSON, personOr } from '../people/answer.js';
import { decodeCursor, encodeCursor } from '../people/cursor.js';
import { peoplePolicy } from '../people/policy.js';
import { type CodeSetup } from '../people/sign-in-code.js';
import { registerPeopleAccessRoutes } from './people-access.js';
import { registerPeopleImportRoutes } from './people-import.js';

const PERSON_PATH = '/people/:id';
const MANAGE_PEOPLE = 'people.manage';
// Someone who holds it over a unit reads the people in it and below it, and nobody else.
const READ_PEOPLE = overUnits('people.read');

// The filter's "no role" value is not a role anyone holds, so it is asked for on its own.
const roleFilter = (role: PeopleQuery['role']): { role?: string; noRole?: boolean } =>
  role === NO_ROLE ? { noRole: true } : { role };

function registerReading(api: Api, db: () => Database): void {
  api.route({
    method: 'get',
    path: '/people',
    access: READ_PEOPLE,
    query: PeopleQuery,
    response: PeoplePage,
    handler: async ({ principal, scope, query }) => {
      const page = await listPeople(db(), scope, {
        search: query.q,
        status: query.status,
        ...roleFilter(query.role),
        limit: query.limit,
        after: query.cursor === undefined ? undefined : decodeCursor(query.cursor),
      });
      return {
        items: await listedPeople(db(), { principal, scope }, page.people),
        nextCursor: page.next ? encodeCursor(page.next) : null,
      };
    },
  });

  api.route({
    method: 'get',
    path: PERSON_PATH,
    access: READ_PEOPLE,
    params: PersonParams,
    response: Person,
    handler: async ({ principal, scope, params }) => {
      const person = await findPerson(db(), scope, params.id);
      if (!person) {
        throw new ApiError('not_found', NO_SUCH_PERSON);
      }
      const [shown] = await shownPeople(db(), principal.organisationId, [person]);
      return shown;
    },
  });
}

function registerEditing(api: Api, db: () => Database): void {
  const policy = peoplePolicy(MANAGE_PEOPLE);

  api.route({
    method: 'post',
    path: '/people',
    access: MANAGE_PEOPLE,
    body: NewPersonBody,
    response: Person,
    status: 201,
    handler: async ({ principal, requestId, body }) =>
      personOr(await createPerson(db(), actorOf(principal, requestId), policy, body)),
  });

  api.route({
    method: 'patch',
    path: PERSON_PATH,
    access: MANAGE_PEOPLE,
    params: PersonParams,
    body: PersonChangesBody,
    response: Person,
    handler: async ({ principal, requestId, params, body }) => {
      const actor = actorOf(principal, requestId);
      const outcome = await updatePerson(db(), actor, policy, params.id, body);
      return shownPerson(db(), principal.organisationId, outcome);
    },
  });
}

export function registerPeopleRoutes(
  api: Api,
  db: () => Database,
  setup: CodeSetup = inviteSetup(),
): void {
  registerReading(api, db);
  registerEditing(api, db);
  registerPeopleAccessRoutes(api, db, setup);
  registerPeopleImportRoutes(api, db, setup);
}
