import 'server-only';
import type { Role } from '@open-lms/contracts';
import { fetchMailStatus } from '../../../../_api/invites';
import { fetchUnits } from '../../../../_api/org-units';
import { giveBlocked } from '../../roles/_rules/holders';
import { ROLES_IN_ORDER } from '../_copy/roles';
import type { Viewer } from '../_person/rules';

/** What the invite dialog needs to know before it opens. */
export interface InviteSetup {
  /** The roles this admin may give, in the order the Roles page shows them. Learner is not one: it is no role. */
  roles: Role[];
  /** Unknown when the teams could not be read: then neither the field nor "add teams later" shows. */
  teams: 'some' | 'none' | 'unknown';
  mailReady: boolean;
}

async function teamsOf(): Promise<InviteSetup['teams']> {
  const answer = await fetchUnits({ limit: 1 });
  if (!answer.ok) {
    return 'unknown';
  }
  return answer.data.items.length > 0 ? 'some' : 'none';
}

/** Read with the list, for an admin who may invite. Nothing here stops an invite: the API decides. */
export async function loadInviteSetup(viewer: Viewer): Promise<InviteSetup> {
  const [teams, mail] = await Promise.all([teamsOf(), fetchMailStatus()]);
  return {
    roles: ROLES_IN_ORDER.filter((role) => giveBlocked(viewer, role) === null),
    teams,
    // A status that could not be read is no reason to say mail is off.
    mailReady: mail.ok ? mail.data.configured : true,
  };
}
