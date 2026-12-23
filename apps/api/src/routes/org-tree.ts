import { type Database } from '@open-lms/db';
import { type Api } from '../http/route.js';
import { registerOrgUnitMemberRoutes } from './org-unit-members.js';
import { registerUnitRoleRoutes } from './org-unit-roles.js';
import { registerOrgUnitRoutes } from './org-units.js';

/** The organisation tree: units, the people in them, and the roles held over them. */
export function registerOrgTreeRoutes(api: Api, db: () => Database): void {
  registerOrgUnitRoutes(api, db);
  registerOrgUnitMemberRoutes(api, db);
  registerUnitRoleRoutes(api, db);
}
