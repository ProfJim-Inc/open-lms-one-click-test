const LTI_TOOL_FIELDS = [
  'name',
  'loginUrl',
  'redirectUris',
  'jwksUrl',
  'publicJwk',
  'targetLinkUri',
  'custom',
  'allowedFields',
] as const;
export type LtiToolField = (typeof LTI_TOOL_FIELDS)[number];
type ToolChange = { changed: LtiToolField[] };

export interface LtiAuditDetails {
  'lti_tool.registered': Record<string, never>;
  'lti_tool.changed': ToolChange;
  'lti_tool.removed': Record<string, never>;
  'lti_key.rotated': Record<string, never>;
}

function toolField(value: unknown): LtiToolField {
  const known = LTI_TOOL_FIELDS.find((field) => field === value);
  if (known === undefined) {
    throw new Error('audit: expected a changed field');
  }
  return known;
}

const none = (): Record<string, never> => ({});

/** What an LTI record keeps: the names of the changed fields only. */
export const LTI_DETAILS: {
  [A in keyof LtiAuditDetails]: (given: LtiAuditDetails[A]) => LtiAuditDetails[A];
} = {
  'lti_tool.registered': none,
  'lti_tool.changed': (given) => ({ changed: given.changed.map(toolField) }),
  'lti_tool.removed': none,
  'lti_key.rotated': none,
};

export const LTI_TARGETS: Record<keyof LtiAuditDetails, string> = {
  'lti_tool.registered': 'lti_tool',
  'lti_tool.changed': 'lti_tool',
  'lti_tool.removed': 'lti_tool',
  'lti_key.rotated': 'lti_platform_key',
};
