import { MyName, MyNameBody } from '@open-lms/contracts';
import { changeOwnName, findOwnName, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf, NO_SUCH_PERSON, refusalOf } from '../people/answer.js';

const MY_NAME_PATH = '/me/name';

// Both routes act on the caller only: whose name it is comes from the token, never from the input.
export function registerMyNameRoutes(api: Api, db: () => Database): void {
  /** The caller's name, and whether they may change it here. */
  api.route({
    method: 'get',
    path: MY_NAME_PATH,
    access: 'signed-in',
    response: MyName,
    errors: ['not_found'],
    handler: async ({ principal }) => {
      const name = await findOwnName(db(), principal);
      if (!name) {
        throw new ApiError('not_found', NO_SUCH_PERSON);
      }
      return name;
    },
  });

  /** The caller changes their own display name, and nothing else. */
  api.route({
    method: 'put',
    path: MY_NAME_PATH,
    access: 'signed-in',
    body: MyNameBody,
    response: MyName,
    errors: ['conflict'],
    handler: async ({ principal, requestId, body, log }) => {
      const outcome = await changeOwnName(db(), actorOf(principal, requestId), body.displayName);
      if (!outcome.ok) {
        log({ level: 'info', msg: 'own name refused', reason: outcome.refused });
        throw refusalOf(outcome.refused);
      }
      log({ level: 'info', msg: 'own name saved' });
      return { displayName: outcome.person.displayName, canChange: true };
    },
  });
}
