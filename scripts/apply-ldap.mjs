// One-time setup for an existing lms realm. See docs/sign-in-ldap.md.
import { readFileSync } from 'node:fs';

const template = readFileSync(new URL('../deploy/keycloak/ldap.json', import.meta.url), 'utf8');

export async function applyLdap(env, request = fetch) {
  function required(key) {
    if (!env[key]?.trim()) throw new Error(`Set ${key}`);
    return env[key];
  }

  const root = required('KEYCLOAK_URL').replace(/\/$/, '') + '/admin/realms/lms/';
  const token = required('KEYCLOAK_ADMIN_TOKEN');
  // Resolve whole JSON values, never interpolate a password into JSON text.
  const { provider, mappers } = JSON.parse(template, (_, value) => {
    const key = typeof value === 'string' && value.match(/^\${(LDAP_\w+)}$/);
    return key ? required(key[1]) : value;
  });
  const vendor = env.LDAP_VENDOR ?? 'openldap';
  if (!['openldap', 'ad'].includes(vendor)) throw new Error('LDAP_VENDOR must be openldap or ad');
  const groupMapper = mappers.find((m) => m.providerId === 'group-ldap-mapper');
  if (vendor === 'ad') {
    Object.assign(provider.config, {
      vendor: ['ad'],
      usernameLDAPAttribute: ['sAMAccountName'],
      rdnLDAPAttribute: ['cn'],
      uuidLDAPAttribute: ['objectGUID'],
      userObjectClasses: ['person,organizationalPerson,user'],
      customUserSearchFilter: ['(objectCategory=person)'],
    });
    groupMapper.config['group.object.classes'] = ['group'];
  }
  if (env.LDAP_TRUST_EMAIL === 'true') provider.config.trustEmail = ['true'];

  async function admin(method, endpoint, body) {
    // Fetch and JSON errors can echo the authorization header or submitted component.
    let response;
    try {
      response = await request(root + endpoint, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
      });
    } catch {
      throw new Error(
        `Keycloak ${method} ${endpoint} failed. Check KEYCLOAK_URL and KEYCLOAK_ADMIN_TOKEN.`,
      );
    }
    if (!response.ok) throw new Error(`Keycloak ${method} ${endpoint} returned ${response.status}`);
    if (method === 'PUT' || method === 'DELETE') return;
    if (method === 'POST' && endpoint === 'components') {
      const id = response.headers.get('Location')?.split('/').pop();
      if (!id) throw new Error('Keycloak did not return a component ID');
      return id;
    }
    try {
      return await response.json();
    } catch {
      throw new Error(`Keycloak ${method} ${endpoint} returned invalid JSON`);
    }
  }

  const providers = await admin('GET', `components?type=${provider.providerType}`);
  if (providers.some((p) => p.name === provider.name)) {
    throw new Error(
      `${provider.name} already exists. Manage it under User federation in Keycloak.`,
    );
  }
  const providerId = await admin('POST', 'components', provider);
  const defaults = await admin('GET', `components?parent=${providerId}`);
  let groupId;
  for (const mapper of mappers) {
    // Keycloak generates a "full name" mapper for AD and "first name" for uid-based LDAP.
    const name = vendor === 'ad' && mapper.name === 'first name' ? 'full name' : mapper.name;
    let existing = defaults.find((m) => m.name === name);
    const component = { ...mapper, parentId: providerId };
    // A generated mapper of another kind (AD's "full name") cannot be turned into this one.
    if (existing && existing.providerId !== mapper.providerId) {
      await admin('DELETE', `components/${existing.id}`);
      existing = undefined;
    }
    if (existing) await admin('PUT', `components/${existing.id}`, component);
    const id = existing?.id ?? (await admin('POST', 'components', component));
    if (mapper === groupMapper) groupId = id;
  }

  async function sync(endpoint) {
    const result = await admin('POST', `user-storage/${providerId}/${endpoint}`);
    const counts = [result?.added, result?.updated];
    if (
      !counts.every((n) => Number.isInteger(n) && n >= 0) ||
      result.ignored ||
      result.failed !== 0
    ) {
      throw new Error(`LDAP sync failed or skipped: ${endpoint}`);
    }
    return { added: result.added, updated: result.updated };
  }

  const groups = await sync(`mappers/${groupId}/sync?direction=fedToKeycloak`);
  const users = await sync('sync?action=triggerFullSync');
  return { providerId, groups, users };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await applyLdap(process.env)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
