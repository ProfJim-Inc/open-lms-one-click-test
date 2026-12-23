import { PersonParams } from '@open-lms/contracts';
import {
  changeScimPerson,
  createScimPerson,
  deleteScimPerson,
  findScimPerson,
  listScimPeople,
  ScimPersonRefused,
  type ScimPeopleFilter,
  type ScimPerson,
} from '@open-lms/db';
import { NO_SUCH_PERSON, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import {
  checkVersion,
  equalityFilter,
  listQuery,
  listResponse,
  projection,
  resourceMeta,
  ScimError,
  USER_SCHEMA,
  type ScimApi,
  type ScimContext,
} from './protocol.js';
import { userInput, userPatch } from './user-input.js';

const USER_PATH = '/Users/:id';
const policy = peoplePolicy('people.manage');
const notFound = () => new ScimError(404, undefined, NO_SUCH_PERSON);

function userId(params: unknown) {
  const parsed = PersonParams.safeParse(params);
  if (!parsed.success) {
    throw notFound();
  }
  return parsed.data.id;
}

function refusal(error: unknown): never {
  if (error instanceof ScimPersonRefused) {
    if (error.reason === 'conflict') {
      throw new ScimError(
        409,
        'uniqueness',
        'A person already uses that userName, email or externalId',
      );
    }
    throw refusalOf(error.reason);
  }
  throw error;
}

function resource(baseUrl: string, person: ScimPerson) {
  return {
    schemas: [USER_SCHEMA],
    id: person.id,
    userName: person.userName,
    externalId: person.externalId ?? undefined,
    active: person.active,
    displayName: person.displayName ?? undefined,
    name: person.name ?? undefined,
    emails: [{ type: 'work', value: person.email, primary: true }],
    meta: resourceMeta(baseUrl, 'User', person),
  };
}

function matching(filter: string): ScimPeopleFilter {
  const { attribute, value } = equalityFilter(filter);
  switch (attribute) {
    case 'username':
      return { attribute: 'userName', value };
    case 'externalid':
      return { attribute: 'externalId', value };
    case 'emails[type eq "work"].value':
      return { attribute: 'email', value };
    default:
      throw new ScimError(400, 'invalidFilter', 'Unsupported User filter attribute');
  }
}

async function list({ db, actor, baseUrl, query }: ScimContext) {
  const { filter, startIndex, count } = listQuery(query);
  const project = projection(query, USER_SCHEMA);
  const { resources, totalResults } = await listScimPeople(db, actor.organisationId, {
    filter: filter === undefined ? undefined : matching(filter),
    startIndex,
    count,
  });
  return listResponse(
    resources.map((row) => project(resource(baseUrl, row))),
    totalResults,
    startIndex,
  );
}

async function get({ db, actor, baseUrl, params, query }: ScimContext) {
  const project = projection(query, USER_SCHEMA);
  const person = await findScimPerson(db, actor.organisationId, userId(params));
  if (!person) {
    throw notFound();
  }
  return project(resource(baseUrl, person));
}

function guard({ baseUrl, ifMatch }: ScimContext) {
  return (row: ScimPerson) => {
    if (ifMatch !== undefined) {
      checkVersion(ifMatch, resourceMeta(baseUrl, 'User', row).version);
    }
  };
}

function update(method: 'put' | 'patch') {
  return async (ctx: ScimContext) => {
    const { db, actor, baseUrl, params, body } = ctx;
    const project = projection(ctx.query, USER_SCHEMA);
    const person = await changeScimPerson(db, actor, policy, userId(params), (current) => {
      guard(ctx)(current);
      return method === 'put' ? userInput(body) : userPatch(current, body);
    }).catch(refusal);
    return project(resource(baseUrl, person));
  };
}

export function registerUsers(api: ScimApi): void {
  api.route('get', '/Users', list);
  api.route('get', USER_PATH, get);
  api.route(
    'post',
    '/Users',
    async ({ db, actor, baseUrl, body, query }) => {
      const project = projection(query, USER_SCHEMA);
      const person = await createScimPerson(db, actor, policy, userInput(body)).catch(refusal);
      return project(resource(baseUrl, person));
    },
    201,
  );
  api.route('put', USER_PATH, update('put'));
  api.route('patch', USER_PATH, update('patch'));
  api.route(
    'delete',
    USER_PATH,
    async (ctx) => {
      await deleteScimPerson(ctx.db, ctx.actor, policy, userId(ctx.params), guard(ctx)).catch(
        refusal,
      );
    },
    204,
  );
}
