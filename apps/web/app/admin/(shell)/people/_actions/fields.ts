/** The fields of a person a screen can put an error on. Shared by the server and the forms. */
export const FIELDS = ['displayName', 'email'] as const;
export type Field = (typeof FIELDS)[number];
