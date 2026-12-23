import {
  IMPORT_MEDIA_TYPE,
  ImportCheckResponse,
  ImportQuery,
  ImportResponse,
} from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { checkImport, importFile } from '../people/import/service.js';
import { type CodeSetup } from '../people/sign-in-code.js';

const MANAGE_PEOPLE = 'people.manage';

/**
 * Adding people from a CSV file, in two steps that take the same file: what it would do, and doing
 * it. No mail goes out and no sign-in account is made.
 */
export function registerPeopleImportRoutes(api: Api, db: () => Database, setup: CodeSetup): void {
  api.route({
    method: 'post',
    path: '/people/import/check',
    access: MANAGE_PEOPLE,
    rawBody: IMPORT_MEDIA_TYPE,
    response: ImportCheckResponse,
    errors: ['payload_too_large'],
    handler: ({ principal, raw }) => checkImport(db(), principal, raw),
  });

  api.route({
    method: 'post',
    path: '/people/import',
    access: MANAGE_PEOPLE,
    query: ImportQuery,
    rawBody: IMPORT_MEDIA_TYPE,
    response: ImportResponse,
    errors: ['payload_too_large', 'conflict'],
    handler: ({ principal, requestId, query, raw, log }) => {
      const asked = { principal, actor: actorOf(principal, requestId), ...query };
      return importFile({ db: db(), setup, log }, asked, raw);
    },
  });
}
