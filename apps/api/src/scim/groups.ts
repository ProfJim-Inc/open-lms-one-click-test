import { GroupParams, NewGroupBody } from '@open-lms/contracts';
import {
  changeScimGroup,
  createScimGroup,
  deleteScimGroup,
  findScimGroup,
  listScimGroups,
  type ScimGroup,
  ScimGroupRefused,
} from '@open-lms/db';
import { groupInput, groupPatch, groupReplacement } from './group-input.js';
import {
  checkVersion,
  equalityFilter,
  GROUP_SCHEMA,
  listQuery,
  listResponse,
  projection,
  resourceMeta,
  type ScimApi,
  type ScimContext,
  ScimError,
} from './protocol.js';

const GROUP_PATH = '/Groups/:id';
const notFound = () => new ScimError(404, undefined, 'There is no such group');

function groupId(params: unknown) {
  const result = GroupParams.safeParse(params);
  if (!result.success) {
    throw notFound();
  }
  return result.data.id;
}

function refusal(error: unknown): never {
  if (!(error instanceof ScimGroupRefused)) {
    throw error;
  }
  switch (error.reason) {
    case 'not_found':
      throw notFound();
    case 'not_owned':
      throw new ScimError(403, 'mutability', 'Only SCIM-managed groups can be renamed or deleted');
    case 'conflict':
      throw new ScimError(409, 'uniqueness', 'A group already uses that displayName or externalId');
    case 'invalid_member':
      throw new ScimError(400, 'invalidValue', 'One or more members cannot be added to this group');
    case 'in_use':
      throw new ScimError(
        409,
        undefined,
        'This group is still in use by an enrolment rule or a learning path',
      );
  }
}

function resource(baseUrl: string, group: ScimGroup) {
  return {
    schemas: [GROUP_SCHEMA],
    id: group.id,
    displayName: group.name,
    externalId: group.sourceId ?? undefined,
    members: group.memberIds.map((value) => ({
      value,
      type: 'User',
      $ref: `${baseUrl}/Users/${value}`,
    })),
    meta: resourceMeta(baseUrl, 'Group', group),
  };
}

function matchingName(filter: string | undefined) {
  if (filter === undefined) {
    return undefined;
  }
  const { attribute, value } = equalityFilter(filter);
  if (attribute !== 'displayname') {
    throw new ScimError(400, 'invalidFilter', 'Groups can only be filtered by displayName');
  }
  const name = NewGroupBody.shape.name.safeParse(value);
  // A well-formed equality filter on an impossible name matches no stored group.
  return name.success ? name.data : '';
}

async function list({ db, actor, baseUrl, query }: ScimContext) {
  const { startIndex, count, filter } = listQuery(query);
  const project = projection(query, GROUP_SCHEMA);
  const { resources, totalResults } = await listScimGroups(db, actor.organisationId, {
    startIndex,
    count,
    name: matchingName(filter),
  });
  const page = resources.map((group) => project(resource(baseUrl, group)));
  return listResponse(page, totalResults, startIndex);
}

async function get({ db, actor, baseUrl, params, query }: ScimContext) {
  const project = projection(query, GROUP_SCHEMA);
  const id = groupId(params);
  const group = await findScimGroup(db, actor.organisationId, id);
  if (!group) {
    throw notFound();
  }
  return project(resource(baseUrl, group));
}

function versionGuard({ ifMatch, baseUrl }: ScimContext) {
  if (ifMatch === undefined) {
    return undefined;
  }
  return (group: ScimGroup) => checkVersion(ifMatch, resourceMeta(baseUrl, 'Group', group).version);
}

function update(read: typeof groupPatch) {
  return async (ctx: ScimContext) => {
    const { db, actor, params, body, baseUrl } = ctx;
    const project = projection(ctx.query, GROUP_SCHEMA);
    const group = await changeScimGroup(
      db,
      actor,
      groupId(params),
      read(body),
      versionGuard(ctx),
    ).catch(refusal);
    return project(resource(baseUrl, group));
  };
}

export function registerGroups(api: ScimApi): void {
  api.route('get', '/Groups', list);
  api.route('get', GROUP_PATH, get);
  api.route(
    'post',
    '/Groups',
    async ({ db, actor, baseUrl, body, query }) => {
      const project = projection(query, GROUP_SCHEMA);
      const group = await createScimGroup(db, actor, groupInput(body)).catch(refusal);
      return project(resource(baseUrl, group));
    },
    201,
  );
  api.route('put', GROUP_PATH, update(groupReplacement));
  api.route('patch', GROUP_PATH, update(groupPatch));
  api.route(
    'delete',
    GROUP_PATH,
    async (ctx) => {
      await deleteScimGroup(ctx.db, ctx.actor, groupId(ctx.params), versionGuard(ctx)).catch(
        refusal,
      );
    },
    204,
  );
}
