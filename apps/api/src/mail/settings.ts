import { webOrigin } from './web-origin.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface SmtpSettings {
  host: string;
  port: number;
  /** TLS from the first byte. Without it the connection is upgraded before any login. */
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

const NEEDED = ['SMTP_HOST', 'SMTP_PORT', 'MAIL_FROM'] as const;
const OPTIONAL = ['SMTP_USER', 'SMTP_PASSWORD', 'SMTP_SECURE'] as const;
const TLS_PORT = 465;
const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$|^\[[0-9a-f:.]+\]$/i;
// One address, alone or after a name. No line break: this goes into a header as it is.
const SENDER = /^(?:[^<>\r\n]*<[^\s<>@]+@[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+)$/;

// Errors name the setting that is wrong and never hold its value: they are logged.
class MailSettingsError extends Error {}

const given = (env: Env, name: string): string | undefined => env[name]?.trim() || undefined;

function portOf(value: string): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new MailSettingsError('SMTP_PORT must be a whole number from 1 to 65535');
  }
  return port;
}

function secureOf(value: string | undefined, port: number): boolean {
  if (value === undefined) {
    return port === TLS_PORT;
  }
  if (value !== 'true' && value !== 'false') {
    throw new MailSettingsError('SMTP_SECURE must be true or false');
  }
  return value === 'true';
}

function loginOf(env: Env): { user?: string; password?: string } {
  const user = given(env, 'SMTP_USER');
  // Not trimmed: a space may be part of it.
  const password = env.SMTP_PASSWORD || undefined;
  if ((user === undefined) !== (password === undefined)) {
    throw new MailSettingsError(
      'SMTP_USER and SMTP_PASSWORD go together: set both, or neither for a server with no login',
    );
  }
  return user === undefined ? {} : { user, password };
}

function checkShapes(host: string, from: string): void {
  if (!HOST.test(host)) {
    throw new MailSettingsError(
      'SMTP_HOST must be a host name or an IP address, without a scheme, port or path',
    );
  }
  if (!SENDER.test(from)) {
    throw new MailSettingsError(
      'MAIL_FROM must be an address such as no-reply@example.com, or a name with one: Name <no-reply@example.com>',
    );
  }
}

/**
 * The mail server to send through, or undefined when no mail setting is given, which is a
 * supported way to run. Half a set is refused, so a typo does not silently turn mail off.
 */
export function mailSettings(env: Env): SmtpSettings | undefined {
  if (![...NEEDED, ...OPTIONAL].some((name) => given(env, name))) {
    return undefined;
  }
  const missing = NEEDED.filter((name) => !given(env, name));
  if (missing.length > 0) {
    throw new MailSettingsError(
      `Mail is half set up: ${missing.join(', ')} missing. Set all of SMTP_HOST, SMTP_PORT and MAIL_FROM, or none of the mail settings.`,
    );
  }
  const [host, port, from] = NEEDED.map((name) => given(env, name) ?? '');
  checkShapes(host, from);
  if (webOrigin(env) === undefined) {
    throw new MailSettingsError(
      'LMS_WEB_URL is needed to send mail: set it to the public address of the web app',
    );
  }
  const portNumber = portOf(port);
  const secure = secureOf(given(env, 'SMTP_SECURE'), portNumber);
  return { host, port: portNumber, secure, ...loginOf(env), from };
}
