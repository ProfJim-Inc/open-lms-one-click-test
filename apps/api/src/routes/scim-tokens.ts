import {
  IssuedScimToken,
  NewScimTokenBody,
  ScimTokenList,
  type ScimToken,
} from '@open-lms/contracts';
import { z } from 'zod';
import {
  createScimToken,
  listScimTokens,
  revokeScimToken,
  type Database,
  type ScimTokenMetadata,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { newScimToken } from '../scim/auth.js';

const PATH = '/admin/scim/tokens';
const ACCESS = 'platform.manage';
const policy = peoplePolicy(ACCESS);
const forbidden = () => new ApiError('forbidden', 'You are not allowed to do this');

function toMetadata(row: ScimTokenMetadata): ScimToken {
  return {
    id: row.id,
    label: row.label,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

function registerIssue(api: Api, db: () => Database): void {
  api.route({
    method: 'post',
    path: PATH,
    access: ACCESS,
    body: NewScimTokenBody,
    response: IssuedScimToken,
    status: 201,
    cacheControl: 'no-store',
    handler: async ({ principal, requestId, body }) => {
      const { id, token, tokenHash } = newScimToken();
      const row = await createScimToken(db(), actorOf(principal, requestId), policy, {
        id,
        tokenHash,
        label: body.label,
      });
      if (!row) {
        throw forbidden();
      }
      return { ...toMetadata(row), token };
    },
  });
}

export function registerScimTokenRoutes(api: Api, db: () => Database): void {
  registerIssue(api, db);
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: ScimTokenList,
    handler: async ({ principal }) => ({
      items: (await listScimTokens(db(), principal.organisationId)).map(toMetadata),
    }),
  });
  api.route({
    method: 'delete',
    path: `${PATH}/:id`,
    access: ACCESS,
    params: z.object({ id: z.guid() }),
    response: z.null(),
    status: 204,
    handler: async ({ principal, requestId, params }) => {
      const result = await revokeScimToken(db(), actorOf(principal, requestId), policy, params.id);
      if (result === 'not_allowed') {
        throw forbidden();
      }
      if (result === 'not_found') {
        throw new ApiError('not_found', 'There is no such SCIM token');
      }
      return null;
    },
  });
}
