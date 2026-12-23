import { describe, expect, it } from 'vitest';
import { fakeMailer, noMailer } from '../mailer.js';
import { startMail } from '../start.js';

const MESSAGE = { to: 'ada@example.com', subject: 'Hello', html: '<p>Hello</p>', text: 'Hello' };

describe('noMailer', () => {
  it('sends nothing and says mail is not set up', async () => {
    expect(noMailer.configured).toBe(false);
    expect(await noMailer.send(MESSAGE)).toEqual({ outcome: 'not_configured' });
  });
});

describe('fakeMailer', () => {
  it('keeps what it was asked to send', async () => {
    const mailer = fakeMailer();
    expect(await mailer.send(MESSAGE)).toEqual({ outcome: 'sent' });
    expect(mailer.sent).toEqual([MESSAGE]);
  });

  it('goes the way a test tells it to', async () => {
    const mailer = fakeMailer(() => ({ outcome: 'failed', reason: 'EENVELOPE 550' }));
    expect(await mailer.send(MESSAGE)).toEqual({ outcome: 'failed', reason: 'EENVELOPE 550' });
    expect(mailer.configured).toBe(true);
  });
});

describe('startMail', () => {
  it('gives the mailer that sends nothing when no mail setting is given', () => {
    expect(startMail({})).toBe(noMailer);
  });

  it('gives a mailer that is set up for a full set', () => {
    const mailer = startMail({
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: '2526',
      MAIL_FROM: 'no-reply@example.com',
      LMS_WEB_URL: 'http://lms.test',
    });
    expect(mailer.configured).toBe(true);
  });

  it('stops the start on half a set', () => {
    expect(() => startMail({ SMTP_HOST: 'smtp.example.com' })).toThrow('Mail is half set up');
  });
});
