import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { smtpMailer, type SmtpMailer } from '../smtp.js';
import { MAX_REQUEUES } from '../transport-options.js';
import {
  dropsAfterGreeting,
  dropsAtOnce,
  startScripted,
  type Script,
  type ScriptedServer,
} from './scripted-server.js';

const mail = { to: 'ada@example.com', subject: 'Hello', html: '<p>Hello</p>', text: 'Hello' };
const DROPPED = { outcome: 'failed', reason: 'ECONNECTION' };

let server: ScriptedServer | undefined;
let mailer: SmtpMailer | undefined;

async function mailerFor(script: Script): Promise<ScriptedServer> {
  server = await startScripted(script);
  mailer = smtpMailer({
    host: '127.0.0.1',
    port: server.port,
    secure: false,
    from: 'no-reply@lms.test',
  });
  return server;
}

afterEach(async () => {
  mailer?.close();
  await server?.close();
  server = undefined;
});

describe('smtpMailer, when the server hangs up', () => {
  it('tries a set number of times more when it is hung up on before the greeting', async () => {
    const dropping = await mailerFor(dropsAtOnce);

    expect(await mailer?.send(mail)).toEqual(DROPPED);

    expect(MAX_REQUEUES).toBeLessThanOrEqual(2);
    expect(dropping.accepted()).toBe(1 + MAX_REQUEUES);
  });

  it('does not try again when it is hung up on after the greeting', async () => {
    const dropping = await mailerFor(dropsAfterGreeting);

    expect(await mailer?.send(mail)).toEqual(DROPPED);

    expect(dropping.accepted()).toBe(1);
  });

  it.each([
    ['before the greeting', dropsAtOnce],
    ['after the greeting', dropsAfterGreeting],
  ])('stops connecting once it has said the mail failed: hung up on %s', async (_when, script) => {
    const dropping = await mailerFor(script);
    await mailer?.send(mail);
    const tries = dropping.accepted();

    // Longer than the library's longest wait between two tries.
    await sleep(2500);

    expect(dropping.accepted()).toBe(tries);
  });
});
