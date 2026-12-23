import { afterEach, describe, expect, it } from 'vitest';
import { inviteMessage } from '../invite-message.js';
import { type SmtpSettings } from '../settings.js';
import { smtpMailer, type SmtpMailer } from '../smtp.js';
import { startCatcher, type Catcher } from './catcher.js';

// The port this suite was given. Other files ask for any free one.
const PORT = Number(process.env.TEST_SMTP_PORT ?? 2526);
const LINK = 'http://lms.test/invite/q83vEjRWeJCrze8BI0VniQ_-aGVsbG8td29ybGQtMTIzNDU2Nzg';
const FROM = 'Harbour School <no-reply@lms.test>';
const mail = {
  to: 'ada@example.com',
  ...inviteMessage({
    organisationName: 'Harbour School',
    recipientEmail: 'ada@example.com',
    inviteUrl: LINK,
    expiresInDays: 7,
    joining: { roles: [], secondStep: false, choosesPassword: true },
  }),
};

// Mail travels with the line ends of the wire.
const asWritten = (part: string): string => part.replaceAll('\r\n', '\n');

let catcher: Catcher | undefined;
let mailer: SmtpMailer | undefined;

const settings = (extra: Partial<SmtpSettings> = {}): SmtpSettings => ({
  host: '127.0.0.1',
  port: PORT,
  secure: false,
  from: FROM,
  ...extra,
});

afterEach(async () => {
  mailer?.close();
  await catcher?.close();
  catcher = undefined;
});

describe('smtpMailer', () => {
  it('delivers the invite to the server, with both parts and the link', async () => {
    catcher = await startCatcher(PORT);
    mailer = smtpMailer(settings());

    expect(await mailer.send(mail)).toEqual({ outcome: 'sent' });

    expect(catcher.mails).toHaveLength(1);
    const [caught] = catcher.mails;
    expect(caught.recipients).toEqual(['ada@example.com']);
    expect(caught.sender).toBe('no-reply@lms.test');
    expect(caught.subject).toBe("You've been invited to join the Harbour School learning platform");
    expect(asWritten(caught.parts['text/plain'])).toBe(mail.text);
    expect(asWritten(caught.parts['text/html'])).toBe(mail.html);
    expect(caught.parts['text/plain']).toContain(LINK);
    expect(caught.parts['text/html']).toContain(`<a href="${LINK}"`);
  });

  it('sends a list over the few connections it keeps open', async () => {
    catcher = await startCatcher(PORT);
    mailer = smtpMailer(settings());
    const to = Array.from({ length: 12 }, (_unused, n) => `person${n}@example.com`);

    const results = await Promise.all(to.map((address) => mailer?.send({ ...mail, to: address })));

    expect(results.every((result) => result?.outcome === 'sent')).toBe(true);
    expect(catcher.mails.flatMap((caught) => caught.recipients).sort()).toEqual([...to].sort());
  });

  it('says the mail failed, with the server’s number, when the address is refused', async () => {
    catcher = await startCatcher(PORT, {
      onRcptTo: (_address, _session, done) => {
        done(Object.assign(new Error('No such user here'), { responseCode: 550 }));
      },
    });
    mailer = smtpMailer(settings());

    expect(await mailer.send(mail)).toEqual({ outcome: 'failed', reason: 'EENVELOPE 550' });
    expect(catcher.mails).toEqual([]);
  });

  it('says the mail failed when no server answers, and does not throw', async () => {
    mailer = smtpMailer(settings());

    const result = await mailer.send(mail);

    expect(result).toMatchObject({ outcome: 'failed' });
    expect(JSON.stringify(result)).not.toContain('ada@example.com');
  });

  it('does not send a password over a connection that cannot be encrypted', async () => {
    let logins = 0;
    catcher = await startCatcher(PORT, {
      authOptional: false,
      allowInsecureAuth: true,
      onAuth: (_auth, _session, done) => {
        logins += 1;
        done(null, { user: 'mailer' });
      },
    });
    mailer = smtpMailer(settings({ user: 'mailer', password: crypto.randomUUID() }));

    expect(await mailer.send(mail)).toMatchObject({ outcome: 'failed' });
    expect(logins).toBe(0);
    expect(catcher.mails).toEqual([]);
  });
});
