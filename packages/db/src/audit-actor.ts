/** Who made a change: a person, the install itself (no id), or a directory's sync key. */
export type AuditActor = {
  organisationId: string;
  requestId: string | null;
} & ({ type?: 'person'; id: string | null } | { type: 'scim_token'; id: string });

export type ScimActor = Extract<AuditActor, { type: 'scim_token' }>;
