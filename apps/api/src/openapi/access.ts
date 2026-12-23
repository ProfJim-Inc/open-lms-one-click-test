interface DescribedRule {
  permission: string;
  /** Set when the permission can also be held over part of the organisation, such as a unit. */
  over?: string;
}

/** Who may call a route, read from its access rule. */
export interface DescribedAccess extends Partial<DescribedRule> {
  kind: 'public' | 'signed-in' | 'permission' | 'any-permission' | 'unknown';
  /** For `any-permission`: holding one of these is enough. */
  anyOf?: DescribedRule[];
}

const SCHEME = 'bearer';
const SIGNED_IN = [{ [SCHEME]: [] }];

/** The one way to sign in: a token from the install's own sign-in server. */
export const SECURITY_SCHEMES = {
  [SCHEME]: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: "An access token from the install's own sign-in server.",
  },
};

function ruleOf(access: unknown): DescribedRule | undefined {
  const rule = typeof access === 'string' ? { permission: access } : access;
  const { permission, over } = (rule ?? {}) as { permission?: unknown; over?: unknown };
  if (typeof permission !== 'string' || permission === '') {
    return undefined;
  }
  return { permission, ...(typeof over === 'string' ? { over } : {}) };
}

/**
 * Takes `unknown` on purpose. A rule is `public`, `signed-in`, a permission, an object naming its
 * permission, as `overUnits` makes, or a list of those two under `anyOf`. Anything else is
 * `unknown`, which the builder reports.
 */
export function describeAccess(access: unknown): DescribedAccess {
  if (access === 'public' || access === 'signed-in') {
    return { kind: access };
  }
  const { anyOf } = (access ?? {}) as { anyOf?: unknown };
  if (Array.isArray(anyOf)) {
    const rules = anyOf.map(ruleOf).filter((rule) => rule !== undefined);
    // One rule nobody can read makes the whole list untrue, so none of it is told.
    const isWhole = rules.length > 0 && rules.length === anyOf.length;
    return isWhole ? { kind: 'any-permission', anyOf: rules } : { kind: 'unknown' };
  }
  const rule = ruleOf(access);
  return rule ? { kind: 'permission', ...rule } : { kind: 'unknown' };
}

const heldOver = (over?: string): string =>
  over ? `, held over the organisation or over one ${over}` : '';

function sentenceOf({ kind, permission, over, anyOf = [] }: DescribedAccess): string {
  if (kind === 'public') {
    return 'Needs no sign-in.';
  }
  if (kind === 'permission') {
    return `Needs sign-in and the \`${permission}\` permission${heldOver(over)}.`;
  }
  if (kind === 'any-permission') {
    const each = anyOf.map((rule) => `\`${rule.permission}\`${heldOver(rule.over)}`);
    return `Needs sign-in and at least one of these permissions: ${each.join('; ')}.`;
  }
  return kind === 'signed-in' ? 'Needs sign-in.' : 'Needs sign-in, and a rule not described here.';
}

/** The access rule as a reader sees it (`description`) and as a tool reads it (the rest). */
export function accessFields(access: DescribedAccess): Record<string, unknown> {
  return {
    description: sentenceOf(access),
    security: access.kind === 'public' ? [] : SIGNED_IN,
    'x-access': access.kind,
    ...(access.permission ? { 'x-permission': access.permission } : {}),
    ...(access.over ? { 'x-permission-over': access.over } : {}),
    ...(access.anyOf ? { 'x-any-permission': access.anyOf } : {}),
  };
}
