// pino matches exact paths, so each field is listed at the top level and one level down.
export const REDACTED = {
  emails: ['email', '*.email'],
  headers: [
    'headers.authorization',
    'headers.cookie',
    'headers["set-cookie"]',
    '*.headers.authorization',
    '*.headers.cookie',
    '*.headers["set-cookie"]',
  ],
  tokens: [
    'token',
    '*.token',
    'accessToken',
    '*.accessToken',
    'refreshToken',
    '*.refreshToken',
    'idToken',
    '*.idToken',
  ],
  passwords: ['password', '*.password'],
  // A learner packet's context holds free text about the person.
  packetContext: ['packet.context', '*.packet.context'],
} as const;

export const REDACT_PATHS: readonly string[] = Object.values(REDACTED).flat();
