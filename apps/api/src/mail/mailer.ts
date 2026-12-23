import { type MailOutcome } from '@open-lms/contracts';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** `reason` is a short code for the log, never the server's words: those can quote an address. */
export type MailResult =
  | { outcome: Extract<MailOutcome, 'sent' | 'not_configured'> }
  | { outcome: Extract<MailOutcome, 'failed'>; reason: string };

/** The one way mail leaves the API. It answers with how it went and never throws. */
export interface Mailer {
  /** False when the install has no mail settings: `send` then sends nothing. */
  readonly configured: boolean;
  send(message: MailMessage): Promise<MailResult>;
}

/** For an install without mail settings: whoever asked is told, and passes the link on by hand. */
export const noMailer: Mailer = {
  configured: false,
  send: () => Promise.resolve({ outcome: 'not_configured' }),
};

export interface FakeMailer extends Mailer {
  readonly sent: MailMessage[];
}

/** For tests: keeps what it was asked to send. `result` decides how each one goes. */
export function fakeMailer(
  result: (message: MailMessage) => MailResult = () => ({ outcome: 'sent' }),
): FakeMailer {
  const sent: MailMessage[] = [];
  return {
    configured: true,
    sent,
    send: (message) => {
      sent.push(message);
      return Promise.resolve(result(message));
    },
  };
}
