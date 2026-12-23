/** The fields of an invite a screen can put an error on. Shared by the server and the form. */
export const INVITE_FIELDS = ['emails', 'role', 'unitId'] as const;
export type InviteField = (typeof INVITE_FIELDS)[number];
