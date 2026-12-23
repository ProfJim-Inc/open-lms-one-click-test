import { createTransport } from 'nodemailer';
import { withDeadline } from './deadline.js';
import { type Mailer, type MailResult } from './mailer.js';
import { type SmtpSettings } from './settings.js';
import { transportOptions } from './transport-options.js';

export interface SmtpMailer extends Mailer {
  /** Ends the connections it keeps open between mails. */
  close(): void;
}

/** All the time one mail gets, the wait for a free connection included. */
export const SEND_DEADLINE_MS = 10_000;

const CODE = /^[A-Z_]{1,40}$/;
const LATE: MailResult = { outcome: 'failed', reason: 'DEADLINE' };

// The library's code and the server's number say enough; its message can hold the address.
function reasonOf(err: unknown): string {
  const { code, responseCode } = (err ?? {}) as { code?: unknown; responseCode?: unknown };
  const name = typeof code === 'string' && CODE.test(code) ? code : 'ERROR';
  return typeof responseCode === 'number' ? `${name} ${responseCode}` : name;
}

async function outcomeOf(sending: () => Promise<unknown>): Promise<MailResult> {
  try {
    await sending();
    return { outcome: 'sent' };
  } catch (err) {
    return { outcome: 'failed', reason: reasonOf(err) };
  }
}

/**
 * Sends through any SMTP server. A few connections are kept open, so a long list goes quickly.
 * Every send ends within `deadlineMs`, whatever the server does or does not do.
 */
export function smtpMailer(settings: SmtpSettings, deadlineMs = SEND_DEADLINE_MS): SmtpMailer {
  const { from } = settings;
  const transport = createTransport(transportOptions(settings));
  return {
    configured: true,
    send(message): Promise<MailResult> {
      const givenUp = new AbortController();
      const { signal } = givenUp;
      const sending = outcomeOf(() => transport.sendMail({ from, ...message, signal }));
      // Aborting takes this mail off the queue, or closes the one connection that holds it.
      return withDeadline(sending, deadlineMs, () => {
        givenUp.abort();
        return LATE;
      });
    },
    close: () => transport.close(),
  };
}
