import { z } from 'zod';
import { NewGroupBody } from '@open-lms/contracts';
import { type ScimGroupChanges } from '@open-lms/db';
import {
  attributePath,
  attributes,
  ExternalId,
  GROUP_SCHEMA,
  patchOperations,
  ScimError,
} from './protocol.js';

const Id = z.guid().toLowerCase();
const Member = attributes({
  value: Id,
  type: z.string().toLowerCase().pipe(z.literal('user')).optional(),
});
const Members = z.array(Member).transform((members) => members.map((member) => member.value));
// Entra also declares its ADSCIM schema when it creates a core Group.
const CoreGroup = z.literal(GROUP_SCHEMA);
const EntraGroup = z.literal(
  'http://schemas.microsoft.com/2006/11/ResourceManagement/ADSCIM/2.0/Group',
);
const GroupInput = attributes({
  schemas: z.union([z.tuple([CoreGroup]), z.tuple([CoreGroup, EntraGroup])]).optional(),
  displayName: NewGroupBody.shape.name,
  externalId: ExternalId.nullish(),
  members: Members.nullish(),
});

export function groupInput(body: unknown) {
  const { displayName, externalId, members } = GroupInput.parse(body);
  return { name: displayName, sourceId: externalId ?? null, memberIds: members ?? [] };
}

export function groupReplacement(body: unknown): ScimGroupChanges {
  const { name, sourceId, memberIds } = groupInput(body);
  return { name, sourceId, members: [{ op: 'replace', ids: memberIds }] };
}

type Operation = ReturnType<typeof patchOperations>[number];
const MEMBER_PATH = /^members\[\s*value\s+eq\s*"([^"]+)"\s*\]$/i;
const invalidPath = () => new ScimError(400, 'invalidPath', 'Unsupported Group attribute path');

// Entra sends a list of references on remove. Okta selects a member in the path.
// An unqualified remove without a value clears the SCIM hold on every member.
function remove(changes: ScimGroupChanges, path: string, value: unknown) {
  switch (path) {
    case 'externalid':
      changes.sourceId = null;
      return;
    case 'displayname':
      throw new ScimError(400, 'mutability', 'A Group must have a displayName');
    case 'members':
      changes.members.push(
        value === undefined
          ? { op: 'replace', ids: [] }
          : { op: 'remove', ids: Members.parse(value) },
      );
      return;
    default: {
      const match = MEMBER_PATH.exec(path);
      if (!match) {
        throw invalidPath();
      }
      changes.members.push({ op: 'remove', ids: [Id.parse(match[1])] });
    }
  }
}

const ObjectValue = z.record(z.string(), z.unknown());

function applyValue(
  changes: ScimGroupChanges,
  op: 'add' | 'replace',
  path: string,
  value: unknown,
) {
  switch (attributePath(path, GROUP_SCHEMA)) {
    case 'displayname':
      changes.name = NewGroupBody.shape.name.parse(value);
      return;
    case 'externalid':
      changes.sourceId = ExternalId.parse(value);
      return;
    case 'members':
      changes.members.push({ op, ids: Members.parse(value) });
      return;
    default:
      throw invalidPath();
  }
}

function apply(changes: ScimGroupChanges, { op, path, value }: Operation) {
  if (op === 'remove') {
    return remove(changes, attributePath(path ?? '', GROUP_SCHEMA), value);
  }
  if (path !== undefined) {
    return applyValue(changes, op, path, value);
  }
  // Okta includes the read-only id alongside the name on a pathless replacement.
  const entries = Object.entries(ObjectValue.parse(value)).filter(
    ([key]) => key.toLowerCase() !== 'id',
  );
  if (!entries.length) {
    throw invalidPath();
  }
  for (const [attribute, data] of entries) {
    applyValue(changes, op, attribute, data);
  }
}

export function groupPatch(body: unknown): ScimGroupChanges {
  const changes: ScimGroupChanges = { members: [] };
  for (const operation of patchOperations(body)) {
    apply(changes, operation);
  }
  return changes;
}
