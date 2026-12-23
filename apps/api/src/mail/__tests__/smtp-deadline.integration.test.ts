import { afterEach, describe, expect, it, vi } from 'vitest';
import { smtpMailer, type SmtpMailer } from '../smtp.js';
import { startCatcher, type Catcher } from './catcher.js';
import {
  neverGreets,
  stallsAfterData,
  startScripted,
  type Script,
  type ScriptedServer,
} from './scripted-server.js';

const DEADLINE_MS = 300;
const LATE = { outcome: 'failed', reason: 'DEADLINE' };
const mail = { to: 'ada@example.com', subject: 'Hello', html: '<p>Hello</p>', text: 'Hello' };

let server: ScriptedServer | undefined;
let catcher: Catcher | undefined;
let mailer: SmtpMailer | undefined;

async function mailerFor(script: Script): Promise<ScriptedServer> {
  server = await startScripted(script);
  mailer = smtpMailer(
    { host: '127.0.0.1', port: server.port, secure: false, from: 'no-reply@lms.test' },
    DEADLINE_MS,
  );
  return server;
}

afterEach(async () => {
  mailer?.close();
  await server?.close();
  await catcher?.close();
  server = undefined;
  catcher = undefined;
});

// Without a deadline these wait for the library's own timeouts: 10 seconds and 30.
describe('smtpMailer, when the server stops answering', { timeout: 5000 }, () => {
  it.each([
    ['never greets', neverGreets],
    ['takes the message and then says nothing', stallsAfterData],
  ])('says the mail failed at the deadline when the server %s', async (_what, script) => {
    const stalling = await mailerFor(script);
    const started = performance.now();

    expect(await mailer?.send(mail)).toEqual(LATE);

    expect(performance.now() - started).toBeLessThan(DEADLINE_MS + 1500);
    expect(stalling.accepted()).toBe(1);
  });

  it.each([
    ['never greets', neverGreets],
    ['takes the message and then says nothing', stallsAfterData],
  ])('closes the connection it gave up on when the server %s', async (_what, script) => {
    const stalling = await mailerFor(script);

    await mailer?.send(mail);

    await vi.waitFor(() => expect(stalling.open()).toBe(0));
  });

  it('gives up on every mail of a list, also the ones still waiting for a connection', async () => {
    await mailerFor(neverGreets);
    const list = Array.from({ length: 8 }, (_unused, n) => ({ ...mail, to: `p${n}@example.com` }));

    const results = await Promise.all(list.map((one) => mailer?.send(one)));

    expect(results).toEqual(list.map(() => LATE));
  });

  it('still sends the next mail after giving up on one', async () => {
    const stalling = await mailerFor(neverGreets);
    await mailer?.send(mail);
    await stalling.close();
    catcher = await startCatcher(stalling.port);

    expect(await mailer?.send(mail)).toEqual({ outcome: 'sent' });
    expect(catcher.mails).toHaveLength(1);
  });
});
