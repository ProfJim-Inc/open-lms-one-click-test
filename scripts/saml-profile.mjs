import { isDeepStrictEqual } from 'node:util';

export function groupAttribute(alias) {
  if (
    typeof alias !== 'string' ||
    !/^[\w-]+$/.test(alias) ||
    alias === '__proto__' ||
    alias === 'prototype' ||
    Object.hasOwn(Object.prototype, alias)
  ) {
    throw new Error(
      `${alias}: use a non-reserved school alias with letters, digits, hyphens or underscores.`,
    );
  }
  return 'samlGroups.' + alias;
}

const adminOnly = { view: ['admin'], edit: ['admin'] };

function validField({ multivalued, defaultValue = null, permissions }) {
  return multivalued === true && defaultValue === null && isDeepStrictEqual(permissions, adminOnly);
}

// Keycloak replaces the whole profile on PUT. Append all missing fields in one update.
export function profileUpdate(profile, aliases, selected = new Set(aliases)) {
  if (!Array.isArray(profile?.attributes)) {
    throw new Error('Invalid Keycloak user profile.');
  }
  const attributes = [...profile.attributes];
  for (const alias of aliases) {
    const name = groupAttribute(alias);
    const matches = attributes.filter((a) => a.name === name);
    if (!matches.length && selected.has(alias)) {
      attributes.push({ name, multivalued: true, permissions: adminOnly });
    } else if (matches.length !== 1 || !validField(matches[0])) {
      throw new Error(
        `Configure one multivalued ${name} attribute with admin-only view and edit permissions and no default value.`,
      );
    }
  }
  if (attributes.length !== profile.attributes.length) {
    return { ...profile, attributes };
  }
}

export async function planProfile(admin, aliases, selected) {
  if (!aliases.length) {
    return;
  }
  const path = 'users/profile';
  const before = await admin('GET', path);
  const after = profileUpdate(before, aliases, selected);
  if (after) {
    const fields = after.attributes.slice(before.attributes.length).map((a) => a.name);
    return { label: 'Add admin-only fields ' + fields.join(', '), path, before, after };
  }
}

export async function checkProfileUnchanged(admin, before) {
  if (!isDeepStrictEqual(await admin('GET', 'users/profile'), before)) {
    throw new Error('User profile changed since preflight. Check its settings and retry.');
  }
}
