import { createHash } from 'node:crypto';
import {
  GROUP_SCHEMA,
  listResponse,
  MAX_COUNT,
  ScimError,
  USER_SCHEMA,
  type ScimApi,
} from './protocol.js';

const CONFIG = {
  patch: { supported: true },
  bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
  filter: { supported: true, maxResults: MAX_COUNT },
  changePassword: { supported: false },
  sort: { supported: false },
  etag: { supported: true },
  authenticationSchemes: [
    {
      type: 'oauthbearertoken',
      name: 'Bearer token',
      description: 'Use the SCIM bearer token issued by your organisation.',
      specUri: 'https://www.rfc-editor.org/rfc/rfc6750',
      primary: true,
    },
  ],
};

function attribute(name: string, description: string) {
  return {
    name,
    description,
    type: 'string',
    multiValued: false,
    required: false,
    caseExact: false,
    mutability: 'readWrite',
    returned: 'default',
    uniqueness: 'none',
  };
}

const externalId = {
  ...attribute('externalId', 'Identifier assigned by the directory.'),
  caseExact: true,
  uniqueness: 'server',
};

const USER = {
  name: 'User',
  id: USER_SCHEMA,
  description: 'A person in the organisation.',
  attributes: [
    externalId,
    {
      ...attribute('userName', 'Unique username within this organisation.'),
      required: true,
      uniqueness: 'server',
    },
    attribute('displayName', 'Name shown in the LMS.'),
    {
      ...attribute('name', 'Parts of the person’s name.'),
      type: 'complex',
      subAttributes: [
        attribute('formatted', 'Full name as formatted by the directory.'),
        attribute('givenName', 'Given name.'),
        attribute('familyName', 'Family name.'),
      ],
    },
    {
      ...attribute('emails', 'The work email used to link the first sign-in.'),
      type: 'complex',
      multiValued: true,
      subAttributes: [
        { ...attribute('value', 'Email address.'), uniqueness: 'server' },
        { ...attribute('type', 'Address type.'), canonicalValues: ['work'] },
        { ...attribute('primary', 'Whether this is the primary address.'), type: 'boolean' },
      ],
    },
    { ...attribute('active', 'Whether the person may sign in.'), type: 'boolean' },
  ],
};

const GROUP = {
  name: 'Group',
  id: GROUP_SCHEMA,
  description: 'A named set of people in the organisation.',
  attributes: [
    externalId,
    {
      ...attribute('displayName', 'Unique group name within this organisation.'),
      required: true,
      uniqueness: 'server',
    },
    {
      ...attribute('members', 'People in the group.'),
      type: 'complex',
      multiValued: true,
      subAttributes: [
        {
          ...attribute('value', 'LMS user ID.'),
          required: true,
          caseExact: true,
          mutability: 'immutable',
        },
        {
          ...attribute('$ref', 'Location of the user.'),
          type: 'reference',
          referenceTypes: ['User'],
          mutability: 'immutable',
        },
        {
          ...attribute('type', 'Member resource type.'),
          canonicalValues: ['User'],
          mutability: 'immutable',
        },
      ],
    },
  ],
};

const SCHEMAS = [USER, GROUP];
const TYPES = SCHEMAS.map(({ name, id, description }) => ({
  id: name,
  name,
  description,
  endpoint: `/${name}s`,
  schema: id,
}));

// The discovery documents ship with the API. Their dates and versions stay fixed across restarts.
const PUBLISHED = '2026-12-22T00:00:00.000Z';

function document<T extends object>(resourceType: string, location: string, fields: T) {
  const digest = createHash('sha256').update(JSON.stringify(fields)).digest('base64url');
  return {
    schemas: [`urn:ietf:params:scim:schemas:core:2.0:${resourceType}`],
    ...fields,
    meta: {
      resourceType,
      location,
      created: PUBLISHED,
      lastModified: PUBLISHED,
      version: `W/"${digest}"`,
    },
  };
}

function collection(
  api: ScimApi,
  resourceType: 'Schema' | 'ResourceType',
  entries: { id: string }[],
): void {
  const path = `/${resourceType}s`;
  const render = (baseUrl: string, entry: { id: string }) =>
    document(resourceType, `${baseUrl}${path}/${entry.id}`, entry);
  api.route('get', path, ({ baseUrl, query }) => {
    // RFC 7644 §4 returns every definition, even when a client asks for a smaller page.
    if (query && typeof query === 'object' && 'filter' in query) {
      throw new ScimError(403, 'invalidFilter', 'Discovery does not support filtering');
    }
    return listResponse(
      entries.map((entry) => render(baseUrl, entry)),
      entries.length,
      1,
    );
  });
  api.route('get', `${path}/:id`, ({ baseUrl, params }) => {
    const entry = entries.find(({ id }) => id === params.id);
    if (!entry) {
      throw new ScimError(404, undefined, 'There is no such SCIM definition');
    }
    return render(baseUrl, entry);
  });
}

export function registerDiscovery(api: ScimApi): void {
  api.route('get', '/ServiceProviderConfig', ({ baseUrl }) =>
    document('ServiceProviderConfig', `${baseUrl}/ServiceProviderConfig`, CONFIG),
  );
  collection(api, 'Schema', SCHEMAS);
  collection(api, 'ResourceType', TYPES);
}
