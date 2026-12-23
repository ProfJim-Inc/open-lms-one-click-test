import type { AuditParty } from '@open-lms/contracts';
import type { LozengeTone } from '@open-lms/maker-ui';
import { providerLabel } from '../../../../_ui/providers';
import { STATUS_COPY, statusLine } from '../../../people/_copy/people';

type Status = AuditParty['status'];

/** Said when the API gives no name. */
const NAMELESS: Readonly<Record<string, string>> = {
  organisation: 'This organisation',
  person: 'A deleted person',
  group: 'A deleted group',
  scim_token: 'A deleted directory connection',
  course: 'A deleted course',
  video: 'A deleted video',
  library_item: 'A deleted library item',
  group_role_mapping: 'A deleted sign-in group rule',
  unit: 'A deleted team or division',
  connector: 'A connector that was removed',
  connector_app: 'A connector that was removed',
  lti_tool: 'A removed outside tool',
  lti_platform_key: 'The signing key for outside tools',
  ai_provider: 'An AI provider whose key was removed',
  learning_path: 'A deleted learning path',
};
const UNKNOWN_PARTY = 'Something this version does not know';
/** A change with no actor: the install itself made it, as the first setup does. */
export const SYSTEM = 'The system';

export const partyName = (party: AuditParty | null): string => {
  if (party === null) {
    return SYSTEM;
  }
  const { type, name } = party;
  // The API names these by their provider, such as `hubspot` or `openai`.
  return (
    (name !== null && /^(connector|ai_provider)/.test(type) ? providerLabel(name) : name) ??
    NAMELESS[type] ??
    UNKNOWN_PARTY
  );
};

const KINDS: Readonly<Record<string, string>> = {
  group: 'Group',
  scim_token: 'Directory sync',
  course: 'Course',
  video: 'Video',
  library_item: 'Library item',
  group_role_mapping: 'Sign-in group',
  organisation: 'Organisation',
  unit: 'Team or division',
  connector: 'Connector',
  connector_app: 'Connector',
  lti_tool: 'Outside tool',
  ai_provider: 'AI provider',
  learning_path: 'Learning path',
};

/** Says what the party is when it is not a person. */
export const partyKind = (party: AuditParty | null): string | null =>
  party === null || party.name === null ? null : (KINDS[party.type] ?? null);

interface StatusWord {
  label: string;
  tone: LozengeTone;
}
/** How the party stands today. Active, the usual case, goes without saying. */
const STATUS: Readonly<Record<Status, StatusWord | null>> = {
  active: null,
  // Not "Added": beside a name in a record it would read as what happened to them.
  invited: { label: statusLine('invited'), tone: STATUS_COPY.invited.tone },
  deactivated: STATUS_COPY.deactivated,
  removed: { label: 'Removed by directory', tone: 'warning' },
  revoked: { label: 'Disconnected', tone: 'neutral' },
  deleted: { label: 'Deleted', tone: 'neutral' },
  unknown: null,
};
export const partyStatus = (party: AuditParty | null): StatusWord | null =>
  party === null || party.name === null ? null : STATUS[party.status];

/** True for a person who still has a page of their own. */
export const hasPage = (party: AuditParty | null): party is AuditParty =>
  party !== null &&
  party.type === 'person' &&
  ['active', 'invited', 'deactivated'].includes(party.status);
