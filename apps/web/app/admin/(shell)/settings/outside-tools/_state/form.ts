import { LtiToolChange, LtiToolInput, type LtiField } from '@open-lms/contracts';
import type { OutsideTool } from './tool';

export type KeyKind = LtiToolInput['key']['kind'];

/** The form as it is typed. */
export interface ToolValues {
  name: string;
  loginUrl: string;
  targetLinkUri: string;
  /** One on each line; empty means the launch address. */
  redirectUris: string;
  keyKind: KeyKind;
  keyUrl: string;
  keyText: string;
  allowedFields: readonly LtiField[];
}

/** The fields something can be wrong with, in the order they are on the page. */
export const TOOL_FIELDS = [
  'name',
  'loginUrl',
  'targetLinkUri',
  'redirectUris',
  'keyUrl',
  'keyText',
] as const;
export type ToolField = (typeof TOOL_FIELDS)[number];

const EMPTY: ToolValues = {
  name: '',
  loginUrl: '',
  targetLinkUri: '',
  redirectUris: '',
  keyKind: 'jwks_url',
  keyUrl: '',
  keyText: '',
  allowedFields: [],
};

export function valuesOf(tool: OutsideTool | null): ToolValues {
  if (tool === null) {
    return EMPTY;
  }
  return {
    name: tool.name,
    loginUrl: tool.loginUrl,
    targetLinkUri: tool.targetLinkUri,
    redirectUris: tool.redirectUris.join('\n'),
    keyKind: tool.keyUrl === null ? 'public_key' : 'jwks_url',
    keyUrl: tool.keyUrl ?? '',
    keyText: '',
    allowedFields: tool.allowedFields,
  };
}

const linesOf = (text: string): string[] => [
  ...new Set(
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

/** The pasted key of this tool stays as it is: nothing new was pasted. */
export const keepsKey = (values: ToolValues, tool: OutsideTool | null): boolean =>
  tool !== null &&
  tool.keyUrl === null &&
  values.keyKind === 'public_key' &&
  values.keyText.trim() === '';

const keyOf = ({ keyKind, keyUrl, keyText }: ToolValues) =>
  keyKind === 'jwks_url'
    ? { kind: keyKind, url: keyUrl.trim() }
    : { kind: keyKind, key: keyText.trim() };

function bodyOf(values: ToolValues, tool: OutsideTool | null) {
  const launch = values.targetLinkUri.trim();
  const redirects = linesOf(values.redirectUris);
  return {
    name: values.name,
    loginUrl: values.loginUrl.trim(),
    targetLinkUri: launch,
    redirectUris: redirects.length > 0 ? redirects : [launch],
    allowedFields: [...values.allowedFields],
    ...(keepsKey(values, tool) ? {} : { key: keyOf(values) }),
  };
}

const KEY_FIELDS: Readonly<Record<string, ToolField>> = {
  'key.url': 'keyUrl',
  'key.key': 'keyText',
};

/** The fields that paths such as `body.loginUrl`, `redirectUris.0` or `key.url` are about. */
export function fieldsOf(paths: readonly string[]): ToolField[] {
  const named = paths.map((path) => {
    const plain = path.replace(/^body\./, '');
    return KEY_FIELDS[plain] ?? plain.split('.')[0];
  });
  return TOOL_FIELDS.filter((field) => named.includes(field));
}

export type ToolCheck =
  { ok: true; body: LtiToolInput | LtiToolChange } | { ok: false; fields: ToolField[] };

/** The form by the rules the API uses. */
export function checkTool(values: ToolValues, tool: OutsideTool | null): ToolCheck {
  const checked = (tool ? LtiToolChange : LtiToolInput).safeParse(bodyOf(values, tool));
  if (checked.success) {
    return { ok: true, body: checked.data };
  }
  const fields = fieldsOf(checked.error.issues.map(({ path }) => path.join('.')));
  const copied = values.redirectUris.trim() === '';
  // A redirect address that was left empty is the launch address, and only that one is wrong.
  return { ok: false, fields: fields.filter((field) => !(copied && field === 'redirectUris')) };
}
