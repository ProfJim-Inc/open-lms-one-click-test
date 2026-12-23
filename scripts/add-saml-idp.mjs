// Add one school to an existing realm. See docs/sign-in-saml.md for the template and permissions.
import { Buffer } from 'node:buffer';
import { info, warn } from 'node:console';
import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { argv, env } from 'node:process';
import { URL } from 'node:url';
import { checkProfileUnchanged, groupAttribute } from './saml-profile.mjs';
import { planSamlMappers, samlProviders } from './saml-mappers.mjs';

const { KEYCLOAK_URL, KEYCLOAK_ADMIN_TOKEN } = env;
if (!argv[2] || !KEYCLOAK_URL || !KEYCLOAK_ADMIN_TOKEN) {
  throw new Error(
    'Set KEYCLOAK_URL and KEYCLOAK_ADMIN_TOKEN, then run node scripts/add-saml-idp.mjs <file.json>',
  );
}

function checkUrl(field, value) {
  const url = typeof value === 'string' && URL.parse(value);
  const local = url?.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!url || (!local && url.protocol !== 'https:') || url.username || url.password || url.hash) {
    throw new Error(`${field} must use HTTPS (HTTP is allowed on localhost)`);
  }
}

// Only the listed fields may cross the Admin API boundary in this shared realm.
function checkShape(label, object, fixed, editable) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) {
    throw new Error(`Expected an object for ${label}`);
  }
  for (const field of Object.keys(object)) {
    if (!Object.hasOwn(fixed, field) && !editable.includes(field)) {
      throw new Error(`Unexpected ${label} field: ${field}`);
    }
  }
  for (const [field, value] of Object.entries(fixed)) {
    if (object[field] !== value) {
      throw new Error(`${label} ${field} must be ${JSON.stringify(value)}`);
    }
  }
}

function hasText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function checkMappers(mappers, target) {
  const names = {
    email: 'Email',
    firstName: 'First name',
    lastName: 'Last name',
    groups: 'Groups',
  };
  if (!Array.isArray(mappers) || mappers.length !== Object.keys(names).length) {
    throw new Error('Expected exactly the four SAML attribute mappers');
  }
  const claims = new Set();
  for (const [source, name] of Object.entries(names)) {
    const groups = source === 'groups';
    const mapper = mappers.find((m) => m?.name === name);
    const label = `SAML attribute mapper for ${source}`;
    checkShape(label, mapper, { identityProviderMapper: 'saml-user-attribute-idp-mapper' }, [
      'name',
      'config',
    ]);
    checkShape(
      label,
      mapper.config,
      groups ? { syncMode: 'FORCE' } : { 'user.attribute': source, syncMode: 'INHERIT' },
      ['attribute.name'],
    );
    if (groups) {
      mapper.config['user.attribute'] = target;
    }
    const claim = mapper.config['attribute.name'];
    // Permit provider-specific claim names, but never swap the built-in claims.
    if (!hasText(claim) || claims.has(claim) || (Object.hasOwn(names, claim) && claim !== source)) {
      throw new Error(`Invalid or duplicate claim name in ${label}`);
    }
    claims.add(claim);
  }
  return claims;
}

// Well-known claims for an email, a sign-in name or a display name. They can change or move to
// someone else, so an account link must never use them. IdPs send them as short names, URIs or OIDs.
const REASSIGNABLE_NAMES = new Set([
  'email',
  'emailaddress',
  'mail',
  'name',
  'upn',
  'userprincipalname',
  'edupersonprincipalname',
]);
const REASSIGNABLE_OIDS = new Set([
  'urn:oid:0.9.2342.19200300.100.1.3', // mail
  'urn:oid:1.3.6.1.4.1.5923.1.1.1.6', // eduPersonPrincipalName
]);

function isReassignable(attribute) {
  const name = attribute.trim().toLowerCase();
  return REASSIGNABLE_OIDS.has(name) || REASSIGNABLE_NAMES.has(name.split(/[/:]/).at(-1));
}

function checkPrincipal({ principalType, principalAttribute, nameIDPolicyFormat }, profileClaims) {
  if (principalType === 'SUBJECT') {
    if (
      nameIDPolicyFormat !== 'urn:oasis:names:tc:SAML:2.0:nameid-format:persistent' ||
      principalAttribute !== undefined
    ) {
      throw new Error('SUBJECT requires a persistent nameIDPolicyFormat and no principalAttribute');
    }
    return;
  }
  if (nameIDPolicyFormat !== undefined && !hasText(nameIDPolicyFormat)) {
    throw new Error('nameIDPolicyFormat must be a non-empty string');
  }
  if (
    principalType !== 'ATTRIBUTE' ||
    !hasText(principalAttribute) ||
    profileClaims.has(principalAttribute.trim()) ||
    isReassignable(principalAttribute)
  ) {
    throw new Error(
      'Use principalType SUBJECT or ATTRIBUTE with an immutable principalAttribute separate from profile claims',
    );
  }
}

const settings = JSON.parse(readFileSync(argv[2], 'utf8'));
checkShape('settings', settings, {}, ['provider', 'mappers']);
const { provider, mappers } = settings;
checkShape(
  'provider',
  provider,
  {
    providerId: 'saml',
    enabled: true,
    trustEmail: false,
    postBrokerLoginFlowAlias: 'LMS after SSO',
  },
  ['alias', 'config'],
);
const { alias, config } = provider;
const groupField = groupAttribute(alias);
checkUrl('KEYCLOAK_URL', KEYCLOAK_URL);
checkShape(
  'provider.config',
  config,
  {
    validateSignature: 'true',
    wantAssertionsSigned: 'true',
    postBindingAuthnRequest: 'false',
    postBindingResponse: 'true',
    syncMode: 'IMPORT',
  },
  [
    'entityId',
    'idpEntityId',
    'singleSignOnServiceUrl',
    'signingCertificate',
    'nameIDPolicyFormat',
    'principalType',
    'principalAttribute',
    'allowedClockSkew',
  ],
);
checkUrl('singleSignOnServiceUrl', config.singleSignOnServiceUrl);
for (const field of ['entityId', 'idpEntityId']) {
  if (!hasText(config[field]) || config[field].includes('<')) {
    throw new Error(`Fill in ${field}`);
  }
}
if (
  config.allowedClockSkew !== undefined &&
  (typeof config.allowedClockSkew !== 'string' ||
    !/^\d+$/.test(config.allowedClockSkew) ||
    Number(config.allowedClockSkew) > 300)
) {
  throw new Error('allowedClockSkew must be a whole number of seconds from 0 to 300');
}
const profileClaims = checkMappers(mappers, groupField);
checkPrincipal(config, profileClaims);

function parseCertificates(values) {
  try {
    // Keycloak accepts a comma-separated list while the IdP rotates its signing key.
    return values.split(',').map((value) => {
      const cert = new X509Certificate(Buffer.from(value, 'base64'));
      if (cert.raw.toString('base64') !== value) {
        throw new Error();
      }
      return cert;
    });
  } catch {
    throw new Error(
      'signingCertificate must be a Base64 X.509 certificate without PEM headers or line breaks',
    );
  }
}

const now = Date.now();
for (const [index, cert] of parseCertificates(config.signingCertificate).entries()) {
  const label = `Signing certificate ${index + 1}`;
  info(`${label} SHA-256 fingerprint: ${cert.fingerprint256}`);
  const remaining = cert.validToDate.getTime() - now;
  if (remaining <= 30 * 24 * 60 * 60 * 1000) {
    const status = remaining <= 0 ? 'expired' : 'expires within 30 days';
    warn(`Warning: ${label} ${status} (${cert.validTo})`);
  }
}

const realm = KEYCLOAK_URL.replace(/\/$/, '') + '/admin/realms/lms';
async function send(method, path, body) {
  const response = await globalThis.fetch(realm + path, {
    method,
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${KEYCLOAK_ADMIN_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Keycloak ${method} ${path} failed (HTTP ${response.status})`);
  }
  return response;
}

const response = await send('GET', '/authentication/flows');
const flows = await response.json();
if (
  !flows.some((flow) => flow.topLevel === true && flow.alias === provider.postBrokerLoginFlowAlias)
) {
  throw new Error(
    `Missing top-level flow "${provider.postBrokerLoginFlowAlias}" in lms. Follow docs/sign-in-saml.md before installing this provider.`,
  );
}

const admin = async (method, path) => (await send(method, '/' + path)).json();
const providers = await samlProviders(admin);
providers.set(alias, true);
const changes = await planSamlMappers(admin, providers, new Set([alias]));

// Only suggest deletion after our own create succeeded, never for an existing alias.
const instances = '/identity-provider/instances';
await send('POST', instances, { ...provider, enabled: false });
try {
  for (const { path, before, after } of changes) {
    if (path === 'users/profile') {
      await checkProfileUnchanged(admin, before);
    }
    await send(before ? 'PUT' : 'POST', '/' + path, after);
  }
  for (const mapper of mappers) {
    await send('POST', `${instances}/${alias}/mappers`, {
      ...mapper,
      identityProviderAlias: alias,
    });
  }
  await send('PUT', `${instances}/${alias}`, provider);
} catch (error) {
  throw new Error(
    `${error.message}. Confirm the new provider is disabled, then DELETE identity-provider/instances/${alias} and rerun the installer.`,
  );
}
