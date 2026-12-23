import { AiProviderBody, AiProviderParams, AiProviderSettings } from '@open-lms/contracts';
import { chooseAiProvider, removeAiProvider, saveAiProvider, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { settingsOf } from '../modules/ai-provider/describe.js';
import { boxOf, endpointFor, keyNeeded } from '../modules/ai-provider/input.js';
import { ownerOf, type AiProviders } from '../modules/ai-provider/settings.js';
import { actorOf, refusalOf } from '../people/answer.js';
import { peoplePolicy } from '../people/policy.js';
import { registerAiProviderCheck } from './ai-provider-check.js';

const PATH = '/admin/ai-provider';
const ONE = `${PATH}/:provider` as const;
const ACCESS = 'platform.manage';
const policy = peoplePolicy(ACCESS);
type GetDb = () => Database;

const noKey = () => new ApiError('not_found', 'There is no key for this provider');

function registerSave(api: Api, db: GetDb, ai: AiProviders): void {
  api.route({
    method: 'put',
    path: ONE,
    access: ACCESS,
    params: AiProviderParams,
    body: AiProviderBody,
    response: AiProviderSettings,
    errors: ['conflict'],
    handler: async ({ principal, requestId, params: { provider }, body }) => {
      const box = boxOf(ai);
      const { organisationId } = principal;
      const { key, model } = body;
      const endpoint = endpointFor(provider, body);
      const owner = ownerOf({ organisationId, provider, endpoint });
      const result = await saveAiProvider(db(), actorOf(principal, requestId), policy, {
        provider,
        model,
        endpoint,
        ...(key && { key: { ...box.seal(key, owner), lastFour: key.slice(-4) } }),
      });
      if (result === 'not_allowed') {
        throw refusalOf('not_allowed');
      }
      if (result === 'key_needed') {
        throw keyNeeded();
      }
      return settingsOf(db(), ai, organisationId);
    },
  });
}

const CHANGES = [
  { method: 'delete', path: ONE, change: removeAiProvider },
  { method: 'post', path: `${ONE}/use`, change: chooseAiProvider },
] as const;

/** Removing a key works whatever the install allows, so one can always be taken away. */
function registerChanges(api: Api, db: GetDb, ai: AiProviders): void {
  for (const { method, path, change } of CHANGES) {
    api.route({
      method,
      path,
      access: ACCESS,
      params: AiProviderParams,
      response: AiProviderSettings,
      errors: ['not_found'],
      handler: async ({ principal, requestId, params: { provider } }) => {
        const result = await change(db(), actorOf(principal, requestId), policy, provider);
        if (result === 'not_allowed') {
          throw refusalOf('not_allowed');
        }
        if (result === 'not_found') {
          throw noKey();
        }
        return settingsOf(db(), ai, principal.organisationId);
      },
    });
  }
}

/** The AI provider an organisation uses, and its key, which is taken in and never given out. */
export function registerAiProviderRoutes(api: Api, db: GetDb, ai: AiProviders): void {
  api.route({
    method: 'get',
    path: PATH,
    access: ACCESS,
    response: AiProviderSettings,
    handler: ({ principal }) => settingsOf(db(), ai, principal.organisationId),
  });
  registerSave(api, db, ai);
  registerChanges(api, db, ai);
  registerAiProviderCheck(api, db, ai);
}
