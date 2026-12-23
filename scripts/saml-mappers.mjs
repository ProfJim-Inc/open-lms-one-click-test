import realm from '../deploy/keycloak/lms-realm.json' with { type: 'json' };
import { groupAttribute, planProfile } from './saml-profile.mjs';

const web = realm.clients.find((c) => c.clientId === 'lms-web');

function matchesConfig(actual, expected) {
  return Object.entries(expected).every(([key, value]) => actual?.[key] === value);
}

const sharedAttribute = (name) => name === 'samlGroups' || name === 'samlGroupsIdp';
const groupTarget = (name) => sharedAttribute(name) || name?.startsWith('samlGroups.');
const targets = ({ config }) => [config?.['user.attribute'], config?.attribute];
const writesGroups = (mapper) => targets(mapper).some(groupTarget);
const membershipMappers = new Set([
  'saml-advanced-group-idp-mapper',
  'oidc-advanced-group-idp-mapper',
  'oidc-hardcoded-group-idp-mapper',
]);

function hasOneSource(config) {
  const sources = [config['attribute.name'], config['attribute.friendly.name']].filter(
    (v) => v !== undefined && v !== null,
  );
  return sources.length === 1 && typeof sources[0] === 'string' && sources[0].trim() !== '';
}

function importsGroups(alias, mappers) {
  const membership = mappers.find((m) => membershipMappers.has(m.identityProviderMapper));
  if (membership) {
    throw new Error(
      `${alias}: remove ${membership.identityProviderMapper}. It grants ordinary Keycloak groups across schools.`,
    );
  }
  const groups = mappers.filter((m) => m.name === 'Groups' || writesGroups(m));
  if (!groups.length) {
    return false;
  }
  const target = groupAttribute(alias);
  if (groups.some((m) => targets(m).some(sharedAttribute))) {
    throw new Error(
      `${alias}: retarget the shared group importer to ${target} and remove any samlGroupsIdp mapper.`,
    );
  }
  const [{ identityProviderMapper, config = {} }] = groups;
  if (
    groups.length !== 1 ||
    identityProviderMapper !== 'saml-user-attribute-idp-mapper' ||
    !matchesConfig(config, { 'user.attribute': target, syncMode: 'FORCE' }) ||
    !hasOneSource(config)
  ) {
    throw new Error(`${alias}: configure one named SAML attribute for ${target} with FORCE sync.`);
  }
  return true;
}

// Other providers can also write a selected school's attribute or grant ordinary groups.
export async function samlProviders(admin) {
  const providers = new Map();
  const instances = 'identity-provider/instances';
  for (let first = 0; ; first += 100) {
    const page = await admin('GET', `${instances}?first=${first}&max=100`);
    for (const { alias, providerId } of page) {
      const path = `${instances}/${encodeURIComponent(alias)}/mappers`;
      const mappers = await admin('GET', path);
      if (providerId === 'saml') {
        providers.set(alias, importsGroups(alias, mappers));
      } else if (mappers.some(writesGroups)) {
        throw new Error(
          `${alias}: remove the non-SAML mapper writing a reserved samlGroups attribute.`,
        );
      }
    }
    if (page.length < 100) {
      return providers;
    }
  }
}

function groupMapper(alias) {
  // Keycloak 26.8.4 splits claim paths on unescaped dots. Hyphens stay literal.
  const name = 'saml_groups.' + alias;
  return {
    name,
    protocol: 'openid-connect',
    protocolMapper: 'oidc-usermodel-attribute-mapper',
    config: {
      'user.attribute': groupAttribute(alias),
      multivalued: 'true',
      'aggregate.attrs': 'false',
      'claim.name': name,
      'jsonType.label': 'String',
      'access.token.claim': 'true',
      'id.token.claim': 'false',
      'userinfo.token.claim': 'false',
      'introspection.token.claim': 'false',
    },
  };
}

// Keycloak also accepts escaped characters and a trailing path separator.
const claimRoot = (claim) => claim?.replaceAll('\\', '').split('.')[0];

function checkClaims(owner, mappers, allowed) {
  for (const { config = {} } of mappers) {
    const attribute = config['user.attribute'];
    const claim = config['claim.name'];
    const root = claimRoot(claim);
    if (groupTarget(attribute) && root === 'groups') {
      throw new Error(`${owner}: remove the mapper that exposes ${attribute} as Keycloak groups.`);
    }
    if (
      (['saml_groups', 'saml_groups_idp', 'saml_idp'].includes(root) && !allowed?.has(claim)) ||
      sharedAttribute(attribute)
    ) {
      throw new Error(
        `Conflicting ${claim ?? attribute} mapper on ${owner}. Remove it before continuing.`,
      );
    }
  }
}

function existingMapper(current, expected) {
  const claim = expected.config['claim.name'];
  const matches = current.filter(
    (m) =>
      m.name === expected.name ||
      (claim ? m.config?.['claim.name'] === claim : m.protocolMapper === expected.protocolMapper),
  );
  const [mapper] = matches;
  if (!mapper) {
    return;
  }
  if (
    matches.length > 1 ||
    mapper.protocolMapper !== expected.protocolMapper ||
    mapper.protocol !== expected.protocol ||
    (claim && !matchesConfig(mapper.config, expected.config))
  ) {
    throw new Error(`Conflicting ${expected.name} mapper on lms-web`);
  }
  return mapper;
}

async function clientMappers(admin, allowed) {
  const clients = await admin('GET', 'clients?clientId=' + web.clientId);
  const client = clients.find((c) => c.clientId === web.clientId);
  if (!client?.id) {
    throw new Error('Missing client ' + web.clientId);
  }
  const models = `clients/${client.id}/protocol-mappers/models`;
  const current = await admin('GET', models);
  checkClaims(web.clientId, current, allowed);
  for (const kind of ['default', 'optional']) {
    const scopes = await admin('GET', `clients/${client.id}/${kind}-client-scopes`);
    for (const scope of scopes) {
      const mappers = await admin('GET', `client-scopes/${scope.id}/protocol-mappers/models`);
      checkClaims(`lms-web scope ${scope.name}`, mappers);
    }
  }
  return { models, current };
}

export async function planSamlMappers(admin, providers, selected, { upgrade = false } = {}) {
  const expected = web.protocolMappers.filter(
    (m) =>
      (upgrade && m.protocolMapper === 'oidc-amr-mapper') || m.config['claim.name'] === 'saml_idp',
  );
  const schools = [...providers].filter(([, imports]) => imports).map(([alias]) => alias);
  const allowed = new Set(['saml_idp', ...schools.map((alias) => 'saml_groups.' + alias)]);
  const { models, current } = await clientMappers(admin, allowed);
  const active = [];
  for (const alias of schools) {
    const mapper = groupMapper(alias);
    if (selected.has(alias)) {
      expected.push(mapper);
      active.push(alias);
    } else if (existingMapper(current, mapper)) {
      active.push(alias);
    }
  }
  const profile = await planProfile(admin, active, selected);
  const changes = profile ? [profile] : [];
  for (const mapper of expected) {
    const before = existingMapper(current, mapper);
    if (!before) {
      changes.push({ label: `Add ${mapper.name} to lms-web`, path: models, after: mapper });
    } else if (!matchesConfig(before.config, mapper.config)) {
      changes.push({
        label: 'Update ' + mapper.name,
        path: models + '/' + before.id,
        before,
        after: { ...before, config: { ...before.config, ...mapper.config } },
      });
    }
  }
  return changes;
}
