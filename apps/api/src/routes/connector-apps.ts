import { z } from 'zod';
import { ConnectorAppBody, ConnectorAppList, ConnectorAppSeen } from '@open-lms/contracts';
import { listApps, removeApp, saveApp, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { personalProvider } from '../modules/connectors/personal.js';
import { type Connectors } from '../modules/connectors/settings.js';
import { actorOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';

const PATH = '/admin/connector-apps';
const ONE = `${PATH}/:provider`;
const ACCESS = 'context.manage';
const policy = peoplePolicy(ACCESS);
const params = z.object({ provider: z.string().max(64) });
const forbidden = () => new ApiError('forbidden', 'You are not allowed to do this');
const changed = () => new ApiError('conflict', 'Someone changed this connector. Look at it again');

function seenOf({ savedAt }: ConnectorAppSeen): Date | null | undefined {
  if (savedAt === undefined) {
    return undefined;
  }
  return savedAt === 'none' ? null : new Date(savedAt);
}

function registerList(api: Api, db: () => Database, { personal }: Connectors): void {
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: ConnectorAppList,
    handler: async ({ principal }) => {
      const saved = await listApps(db(), principal.organisationId);
      const { providers = [], returnUrl = '' } = personal ?? {};
      const items = providers.map(({ id, name }) => {
        const app = saved.find(({ provider }) => provider === id);
        return {
          provider: id,
          name,
          returnUrl,
          clientId: app?.clientId ?? null,
          savedAt: app?.savedAt.toISOString() ?? null,
          people: app?.people ?? 0,
          lastSyncedAt: app?.lastSyncedAt?.toISOString() ?? null,
        };
      });
      return { items };
    },
  });
}

function registerSave(api: Api, db: () => Database, connectors: Connectors): void {
  api.route({
    method: 'put',
    path: ONE,
    access: ACCESS,
    params,
    query: ConnectorAppSeen,
    body: ConnectorAppBody,
    response: z.null(),
    status: 204,
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params: { provider }, query, body }) => {
      if (!personalProvider(connectors, provider)) {
        throw new ApiError('not_found', 'There is no such connector');
      }
      const { organisationId } = principal;
      const owner = { organisationId, provider, use: 'app' } as const;
      const app = {
        provider,
        clientId: body.clientId,
        ...connectors.box.seal(body.clientSecret, owner),
      };
      const actor = actorOf(principal, requestId);
      const result = await saveApp(db(), actor, policy, app, seenOf(query));
      if (result !== 'saved') {
        throw result === 'changed' ? changed() : forbidden();
      }
      return null;
    },
  });
}

function registerRemove(api: Api, db: () => Database): void {
  api.route({
    method: 'delete',
    path: ONE,
    access: ACCESS,
    params,
    query: ConnectorAppSeen,
    response: z.null(),
    status: 204,
    errors: ['not_found', 'conflict'],
    handler: async ({ principal, requestId, params: { provider }, query }) => {
      const actor = actorOf(principal, requestId);
      const result = await removeApp(db(), actor, policy, provider, seenOf(query));
      if (result === 'changed') {
        throw changed();
      }
      if (result === 'not_allowed') {
        throw forbidden();
      }
      if (result === 'not_found') {
        throw new ApiError('not_found', 'No app is saved for this connector');
      }
      return null;
    },
  });
}

/**
 * The company's own app at each provider. Saving one is what lets people connect their account
 * there; removing it disconnects them all.
 */
export function registerConnectorAppRoutes(
  api: Api,
  db: () => Database,
  connectors: Connectors,
): void {
  registerList(api, db, connectors);
  registerSave(api, db, connectors);
  registerRemove(api, db);
}
