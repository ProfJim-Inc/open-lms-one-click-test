import { createHash } from 'node:crypto';
import { z } from 'zod';
import { type Database, type ScimActor } from '@open-lms/db';

export const USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';
export const GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const PATCH_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';
export const MAX_COUNT = 100;
export const ExternalId = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[^\p{Cc}]*$/u);

export interface ScimContext {
  db: Database;
  actor: ScimActor;
  baseUrl: string;
  params: Record<string, string>;
  body: unknown;
  query: unknown;
  ifMatch?: string;
}

export interface ScimApi {
  route(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    handler: (context: ScimContext) => unknown,
    status?: number,
  ): void;
}

export class ScimError extends Error {
  constructor(
    readonly status: number,
    readonly scimType: string | undefined,
    detail: string,
  ) {
    super(detail);
  }
}

// Versions cover the full resource, including changes that share a millisecond or
// originate in a separate membership table. Public proxy addresses are not part of the id.
export function resourceMeta(
  baseUrl: string,
  resourceType: 'User' | 'Group',
  row: { id: string; createdAt: Date; updatedAt: Date },
) {
  return {
    resourceType,
    created: row.createdAt.toISOString(),
    lastModified: row.updatedAt.toISOString(),
    location: `${baseUrl}/${resourceType}s/${row.id}`,
    version: `W/"${createHash('sha256').update(JSON.stringify(row)).digest('base64url')}"`,
  };
}

// Called after the row is locked, before any write. SCIM clients echo weak tags verbatim.
export function checkVersion(ifMatch: string | undefined, version: string): void {
  if (
    ifMatch !== undefined &&
    ifMatch !== '*' &&
    !ifMatch.split(',').some((tag) => tag.trim() === version)
  ) {
    throw new ScimError(
      412,
      undefined,
      'The resource has changed. Read it again before updating it',
    );
  }
}

export const listResponse = (resources: unknown[], totalResults: number, startIndex: number) => ({
  schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
  totalResults,
  startIndex,
  itemsPerPage: resources.length,
  Resources: resources,
});

const Integer = z
  .string()
  .regex(/^-?\d+$/)
  .transform(Number)
  .pipe(z.int());
const ListQuery = z.object({
  startIndex: Integer.default(1),
  count: Integer.default(50),
  filter: z.string().optional(),
});

export function listQuery(query: unknown) {
  const { startIndex, count, filter } = ListQuery.parse(query);
  return {
    startIndex: Math.max(1, startIndex),
    count: Math.min(MAX_COUNT, Math.max(0, count)),
    filter,
  };
}

const Selection = attributes({
  attributes: z.string().optional(),
  excludedAttributes: z.string().optional(),
});

function subAttributes(value: object, paths: Set<string>, prefix: string, include: boolean) {
  const select = (item: object) => {
    const parts = Object.entries(item).filter(
      ([key]) => paths.has(prefix + key.toLowerCase()) === include,
    );
    return parts.length ? Object.fromEntries(parts) : undefined;
  };
  if (!Array.isArray(value)) {
    return select(value);
  }
  const items = value.map(select).filter(Boolean);
  return items.length || !value.length ? items : undefined;
}

export function attributePath(path: string, schema: string) {
  const lower = path.toLowerCase();
  const prefix = `${schema.toLowerCase()}:`;
  return lower.startsWith(prefix) ? lower.slice(prefix.length) : lower;
}

// Parse once, before any write. Project only the finished resource so that the
// list envelope, metadata and version never depend on the requested fields.
export function projection(query: unknown, schema: string) {
  const { attributes: included, excludedAttributes: excluded } = Selection.parse(query);
  if (included !== undefined && excluded !== undefined) {
    throw new ScimError(400, 'invalidSyntax', 'Specify either attributes or excludedAttributes');
  }
  const selection = included ?? excluded;
  if (selection === undefined) {
    return (resource: Record<string, unknown>) => resource;
  }
  const include = included !== undefined;
  const paths = new Set(selection.split(',').map((item) => attributePath(item.trim(), schema)));
  const parents = new Set([...paths].map((path) => path.split('.')[0]));
  return ({ schemas, id, meta, ...fields }: Record<string, unknown>) => {
    const result: Record<string, unknown> = { schemas, id, meta };
    for (const [name, value] of Object.entries(fields)) {
      const key = name.toLowerCase();
      if (!paths.has(key) && parents.has(key) && value && typeof value === 'object') {
        result[name] = subAttributes(value, paths, `${key}.`, include);
      } else if (paths.has(key) === include) {
        result[name] = value;
      }
    }
    return result;
  };
}

// Only a single equality is supported. Decode the entire operand as a JSON string so
// escaped quotes are data and trailing boolean clauses cannot silently narrow a search.
const FILTER = /^([a-z]+|emails\[\s*type\s+eq\s+"work"\s*\]\.value)\s+eq\s+(".*")$/i;
export function equalityFilter(filter: string): { attribute: string; value: string } {
  const match = FILTER.exec(filter.trim());
  if (match) {
    try {
      const value: unknown = JSON.parse(match[2]);
      if (typeof value === 'string' && !/\p{Cc}/u.test(value)) {
        const name = match[1].toLowerCase();
        return {
          attribute: name.startsWith('emails[') ? 'emails[type eq "work"].value' : name,
          value,
        };
      }
    } catch {
      // Invalid escapes and a second expression are both invalid filters.
    }
  }
  throw new ScimError(
    400,
    'invalidFilter',
    'Expected a supported equality filter with a quoted value',
  );
}

// SCIM attribute names are case-insensitive. Canonicalise just the declared fields at
// each level. Ambiguous duplicates must not silently choose a different active flag.
export function attributes<T extends z.ZodRawShape>(shape: T) {
  const names = new Map(Object.keys(shape).map((name) => [name.toLowerCase(), name]));
  return z.preprocess((input) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return input;
    }
    const result: Record<string, unknown> = Object.create(null);
    for (const [key, value] of Object.entries(input)) {
      const name = names.get(key.toLowerCase());
      if (name && Object.hasOwn(result, name)) {
        throw new ScimError(400, 'invalidSyntax', 'A SCIM attribute was supplied twice');
      }
      if (name) {
        result[name] = value;
      }
    }
    return result;
  }, z.object(shape));
}

const Operation = attributes({
  op: z
    .string()
    .toLowerCase()
    .pipe(z.enum(['add', 'replace', 'remove'])),
  path: z.string().trim().min(1).optional(),
  value: z.unknown().optional(),
}).refine(({ op, path, value }) => (op === 'remove' ? path !== undefined : value !== undefined));

const Patch = attributes({
  schemas: z.array(z.literal(PATCH_SCHEMA)).length(1).optional(),
  Operations: z.array(Operation).min(1),
});

export function patchOperations(body: unknown) {
  const parsed = Patch.safeParse(body);
  if (!parsed.success) {
    throw new ScimError(
      400,
      'invalidSyntax',
      'Expected a SCIM PatchOp with add, replace or remove operations',
    );
  }
  return parsed.data.Operations;
}
