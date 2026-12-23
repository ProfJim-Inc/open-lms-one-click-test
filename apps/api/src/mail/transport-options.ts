import { BlockList, isIP } from 'node:net';
import { type SMTPPoolOptions } from 'nodemailer';
import { type SmtpSettings } from './settings.js';

const loopback = new BlockList();
loopback.addSubnet('127.0.0.0', 8);
loopback.addAddress('::1', 'ipv6');

/** Whether mail to this host never leaves the machine, as with a catcher used while developing. */
function isThisMachine(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (name === 'localhost' || name.endsWith('.localhost')) {
    return true;
  }
  const family = isIP(name);
  return family !== 0 && loopback.check(name, family === 6 ? 'ipv6' : 'ipv4');
}

/**
 * How often a mail goes back in the queue when its connection closes before the greeting. The
 * library's own default is 5, and a negative number would mean for ever.
 */
export const MAX_REQUEUES = 2;

/** What the mail library is given for these settings: a few connections, kept open. */
export function transportOptions(settings: SmtpSettings): SMTPPoolOptions & { pool: true } {
  const { host, port, secure, user, password } = settings;
  return {
    host,
    port,
    secure,
    // Neither a password nor an invite link crosses a network before the connection is encrypted.
    requireTLS: !secure && (user !== undefined || !isThisMachine(host)),
    ...(user === undefined ? {} : { auth: { user, pass: password } }),
    pool: true,
    maxConnections: 5,
    maxRequeues: MAX_REQUEUES,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  };
}
