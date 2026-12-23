import { z } from 'zod';
import { ConnectorError } from '@open-lms/connectors';
import {
  ConnectorList,
  ConnectorSignIn,
  FinishedSignIn,
  FinishSignInBody,
} from '@open-lms/contracts';
import {
  listApps,
  listConnections,
  removeConnection,
  requestSync,
  saveOwnConnection,
  type Database,
  type PeoplePolicy,
} from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import {
  beginSignIn,
  forgetToken,
  personalProvider,
  resumeSignIn,
  type Finished,
} from '../modules/connectors/personal.js';
import { type Connectors } from '../modules/connectors/settings.js';
import { stateOf } from '../modules/connectors/state.js';
import { actorOf } from '../people/answer.js';

const PATH = '/me/connectors';
const ONE = `${PATH}/:provider`;
const params = z.object({ provider: z.string().max(64) });

// Everyone may act on their own account, so no role is asked for; someone deactivated is refused
// before a policy is. Nothing here touches another person, so the rest always answers no.
const OWN: PeoplePolicy = {
  mayAct: () => true,
  mayManage: () => false,
  mayAssign: () => false,
  canManageRoles: () => false,
  protectedRole: '',
};

const forbidden = () => new ApiError('forbidden', 'You are not allowed to do this');
const notConnected = () => new ApiError('not_found', 'You have not connected this');
const notOffered = () => new ApiError('not_found', 'Your organisation has not set this up');
const refused = (message: string) => new ApiError('validation_failed', message);
const personOf = ({ organisationId, id }: Principal) => ({ organisationId, userId: id });

async function tokenOf({ provider: { name }, token }: Finished): Promise<string> {
  try {
    return await token();
  } catch (err) {
    if (!(err instanceof ConnectorError)) {
      throw err;
    }
    const answers = {
      key_refused: () => refused(`${name} did not finish the sign-in. Connect again`),
      missing_access: () => refused(`${name} was not allowed. Connect again and allow it`),
      app_refused: () =>
        new ApiError('conflict', `${name} is not set up correctly. Tell your admin`),
      unavailable: () =>
        new ApiError('provider_unavailable', `${name} did not answer. Try again later`),
    };
    throw answers[err.reason]();
  }
}

function registerSignIn(api: Api, db: () => Database, connectors: Connectors): void {
  api.route({
    method: 'post',
    path: `${ONE}/sign-in`,
    access: 'signed-in',
    params,
    response: ConnectorSignIn,
    errors: ['not_found'],
    handler: async ({ principal, params: { provider: id } }) => {
      const provider = personalProvider(connectors, id);
      const url = provider && (await beginSignIn(db(), connectors, personOf(principal), provider));
      if (!url) {
        throw notOffered();
      }
      return { url };
    },
  });
}

function registerFinish(api: Api, db: () => Database, connectors: Connectors): void {
  /** Called by the return page, signed in as the person who left. */
  api.route({
    method: 'post',
    path: `${PATH}/finish`,
    access: 'signed-in',
    body: FinishSignInBody,
    response: FinishedSignIn,
    errors: ['forbidden', 'not_found', 'conflict', 'provider_unavailable'],
    handler: async ({ principal, requestId, body }) => {
      const person = personOf(principal);
      const finished = await resumeSignIn(db(), connectors, person, body);
      if (!finished) {
        throw refused('This sign-in is no longer valid. Connect again');
      }
      const { id, name } = finished.provider;
      const token = await tokenOf(finished);
      const sealed = connectors.box.seal(token, { ...person, provider: id });
      const actor = actorOf(principal, requestId);
      const result = await saveOwnConnection(db(), actor, OWN, { provider: id, ...sealed });
      if (result !== 'saved') {
        throw result === 'no_app' ? notOffered() : forbidden();
      }
      return { provider: id, name };
    },
  });
}

function registerDisconnect(api: Api, db: () => Database, connectors: Connectors): void {
  api.route({
    method: 'delete',
    path: ONE,
    access: 'signed-in',
    params,
    response: z.null(),
    status: 204,
    errors: ['forbidden', 'not_found'],
    handler: async ({ principal, requestId, params: { provider: id }, log }) => {
      const actor = actorOf(principal, requestId);
      const result = await removeConnection(db(), actor, OWN, { provider: id, own: true });
      if ('refused' in result) {
        throw result.refused === 'not_allowed' ? forbidden() : notConnected();
      }
      const owner = { ...personOf(principal), provider: id };
      const token = connectors.box.open(result.removed, owner);
      const revoked = await forgetToken(db(), connectors, owner, token);
      log({ level: 'info', msg: 'own connector disconnected', provider: id, revoked });
      return null;
    },
  });
}

function registerList(api: Api, db: () => Database, { personal }: Connectors): void {
  /** The providers the organisation set up, and how the caller's own connection is doing. */
  api.route({
    method: 'get',
    path: PATH,
    access: 'signed-in',
    response: ConnectorList,
    handler: async ({ principal }) => {
      const apps = await listApps(db(), principal.organisationId);
      const held = await listConnections(db(), personOf(principal));
      const offered = personal?.providers ?? [];
      const items = offered
        .filter(({ id }) => apps.some((app) => app.provider === id))
        .map((provider) =>
          stateOf(
            provider,
            held.find((connection) => connection.provider === provider.id),
          ),
        );
      return { items };
    },
  });
}

/** A person's own accounts. Every route acts on the caller only, and needs no role. */
export function registerMyConnectorRoutes(
  api: Api,
  db: () => Database,
  connectors: Connectors,
): void {
  registerList(api, db, connectors);
  registerSignIn(api, db, connectors);
  registerFinish(api, db, connectors);
  registerDisconnect(api, db, connectors);
  api.route({
    method: 'post',
    path: `${ONE}/sync`,
    access: 'signed-in',
    params,
    response: z.null(),
    status: 202,
    errors: ['not_found'],
    handler: async ({ principal, params: { provider } }) => {
      if (!(await requestSync(db(), personOf(principal), provider))) {
        throw notConnected();
      }
      return null;
    },
  });
}
