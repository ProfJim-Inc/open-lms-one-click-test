import type { JWTPayload } from 'jose';
import { GroupPath, SamlGroupKey } from '@open-lms/contracts';

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function schoolAlias(alias: unknown): alias is string {
  return (
    typeof alias === 'string' &&
    /^[\w-]+$/.test(alias) &&
    alias !== '__proto__' &&
    alias !== 'prototype' &&
    !Object.hasOwn(Object.prototype, alias)
  );
}

function schoolGroups({ saml_idp: alias, saml_groups }: JWTPayload): string[] {
  // Linked accounts can carry several schools' groups. Only the session's school applies.
  if (
    !schoolAlias(alias) ||
    typeof saml_groups !== 'object' ||
    saml_groups === null ||
    Array.isArray(saml_groups) ||
    !Object.hasOwn(saml_groups, alias)
  ) {
    return [];
  }
  const names = (saml_groups as Record<string, unknown>)[alias];
  if (!strings(names)) {
    return [];
  }
  const keys = names.map((name) => `saml:${alias}:${name}`);
  return keys.every((key) => SamlGroupKey.safeParse(key).success) ? keys : [];
}

export function groupClaims(payload: JWTPayload): string[] | undefined {
  const paths = strings(payload.groups)
    ? payload.groups.filter((path) => GroupPath.safeParse(path).success)
    : undefined;
  const school = schoolGroups(payload);
  if (!paths && !school.length) {
    return undefined;
  }
  return [...new Set([...(paths ?? []), ...school])];
}
