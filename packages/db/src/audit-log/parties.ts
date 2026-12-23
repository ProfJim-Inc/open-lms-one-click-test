import { and, eq, inArray } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import * as schema from '../schema.js';
import { keptNames } from './kept-names.js';
import { type AuditPartyRecord, type AuditPartyStatus } from './types.js';
import { type PartyKey } from './within.js';

const {
  aiProviderKeys,
  connectorApps,
  connectorConnections,
  courses,
  groupRoleMappings,
  groups,
  libraryItems,
  ltiPlatformKeys,
  ltiTools,
  learningPaths,
  organisations,
  orgUnits,
  scimTokens,
  users,
  videos,
} = schema;

interface Named {
  name: string | null;
  status: AuditPartyStatus;
}
type Lookup = (
  tx: Transaction,
  organisationId: string,
  ids: string[],
) => Promise<[string, Named][]>;

const people: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      status: users.status,
      scimDeletedAt: users.scimDeletedAt,
    })
    .from(users)
    .where(and(eq(users.organisationId, organisationId), inArray(users.id, ids)));
  return rows.map((row) => [
    row.id,
    { name: row.displayName ?? row.email, status: row.scimDeletedAt ? 'removed' : row.status },
  ]);
};

const mappings: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: groupRoleMappings.id, name: groupRoleMappings.groupPath })
    .from(groupRoleMappings)
    .where(
      and(eq(groupRoleMappings.organisationId, organisationId), inArray(groupRoleMappings.id, ids)),
    );
  return rows.map((row) => [row.id, { name: row.name, status: 'active' }]);
};

const coursesNamed: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: courses.id, title: courses.title })
    .from(courses)
    .where(and(eq(courses.organisationId, organisationId), inArray(courses.id, ids)));
  return rows.map((row) => [row.id, { name: row.title, status: 'active' }]);
};

const pathsNamed: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: learningPaths.id, title: learningPaths.title })
    .from(learningPaths)
    .where(and(eq(learningPaths.organisationId, organisationId), inArray(learningPaths.id, ids)));
  return rows.map((row) => [row.id, { name: row.title, status: 'active' }]);
};

const videosNamed: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: videos.id, fileName: videos.fileName, state: videos.state })
    .from(videos)
    .where(and(eq(videos.organisationId, organisationId), inArray(videos.id, ids)));
  return rows.map((row) => [
    row.id,
    { name: row.fileName, status: row.state === 'deleting' ? 'deleted' : 'active' },
  ]);
};

const libraryItemsNamed: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: libraryItems.id, title: libraryItems.title })
    .from(libraryItems)
    .where(and(eq(libraryItems.organisationId, organisationId), inArray(libraryItems.id, ids)));
  return rows.map((row) => [row.id, { name: row.title, status: 'active' }]);
};

const tokens: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: scimTokens.id, label: scimTokens.label, revokedAt: scimTokens.revokedAt })
    .from(scimTokens)
    .where(and(eq(scimTokens.organisationId, organisationId), inArray(scimTokens.id, ids)));
  return rows.map((row) => [
    row.id,
    { name: row.label, status: row.revokedAt ? 'revoked' : 'active' },
  ]);
};

const tools: Lookup = async (tx, organisationId, ids) => {
  const rows = await tx
    .select({ id: ltiTools.id, name: ltiTools.name, removedAt: ltiTools.removedAt })
    .from(ltiTools)
    .where(and(eq(ltiTools.organisationId, organisationId), inArray(ltiTools.id, ids)));
  return rows.map((row) => [
    row.id,
    { name: row.name, status: row.removedAt ? 'removed' : 'active' },
  ]);
};

// The keys belong to the install, not to an organisation, and have no name.
const platformKeys: Lookup = async (tx, _organisationId, ids) => {
  const rows = await tx
    .select({ kid: ltiPlatformKeys.kid })
    .from(ltiPlatformKeys)
    .where(inArray(ltiPlatformKeys.kid, ids));
  return rows.map((row) => [row.kid, { name: null, status: 'active' }]);
};

const namesOf =
  (table: typeof groups | typeof orgUnits): Lookup =>
  async (tx, organisationId, ids) => {
    const { id, name, organisationId: owner } = table;
    const rows = await tx
      .select({ id, name })
      .from(table)
      .where(and(eq(owner, organisationId), inArray(id, ids)));
    return rows.map((row) => [row.id, { name: row.name, status: 'active' }]);
  };

// These go by the name of their provider.
const providersOf =
  (table: typeof connectorConnections | typeof connectorApps | typeof aiProviderKeys): Lookup =>
  async (tx, organisationId, ids) => {
    const { id, provider, organisationId: owner } = table;
    const rows = await tx
      .select({ id, name: provider })
      .from(table)
      .where(and(eq(owner, organisationId), inArray(id, ids)));
    return rows.map((row) => [row.id, { name: row.name, status: 'active' }]);
  };

const organisation: Lookup = async (tx, organisationId, ids) => {
  if (!ids.includes(organisationId)) {
    return [];
  }
  const rows = await tx
    .select({ id: organisations.id, name: organisations.name })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  return rows.map((row) => [row.id, { name: row.name, status: 'active' }]);
};

// A lookup that names something also matches the organisation: an id from another one names nothing.
const LOOKUPS = new Map<string, Lookup>([
  ['organisation', organisation],
  ['person', people],
  ['group', namesOf(groups)],
  ['group_role_mapping', mappings],
  ['course', coursesNamed],
  ['learning_path', pathsNamed],
  ['video', videosNamed],
  ['library_item', libraryItemsNamed],
  ['scim_token', tokens],
  ['lti_tool', tools],
  ['lti_platform_key', platformKeys],
  ['unit', namesOf(orgUnits)],
  ['connector', providersOf(connectorConnections)],
  ['connector_app', providersOf(connectorApps)],
  ['ai_provider', providersOf(aiProviderKeys)],
]);

export type PartyOf = (type: string, id: string) => AuditPartyRecord;

function byType(parties: readonly PartyKey[]): Map<string, Set<string>> {
  const wanted = new Map<string, Set<string>>();
  for (const { type, id } of parties.filter((party) => LOOKUPS.has(party.type))) {
    wanted.set(type, (wanted.get(type) ?? new Set()).add(id));
  }
  return wanted;
}

/**
 * Names everyone and everything on a page, one query per kind, by primary key. A deleted course,
 * learning path, unit or group has the name its deletion kept.
 */
export async function nameParties(
  tx: Transaction,
  organisationId: string,
  parties: readonly PartyKey[],
): Promise<PartyOf> {
  const named = new Map<string, Named>();
  const wanted = byType(parties);
  for (const [type, ids] of wanted) {
    const lookup = LOOKUPS.get(type) as Lookup;
    for (const [id, party] of await lookup(tx, organisationId, [...ids])) {
      named.set(`${type}:${id}`, party);
    }
  }
  for (const [key, name] of await keptNames(tx, organisationId, wanted, named)) {
    named.set(key, { name, status: 'deleted' });
  }
  return (type, id) => {
    const party = named.get(`${type}:${id}`);
    if (party) {
      return { type, id, ...party };
    }
    return { type, id, name: null, status: LOOKUPS.has(type) ? 'deleted' : 'unknown' };
  };
}
