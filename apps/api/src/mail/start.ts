import { noMailer, type Mailer } from './mailer.js';
import { mailSettings } from './settings.js';
import { smtpMailer } from './smtp.js';

type Env = Readonly<Record<string, string | undefined>>;

/** The mailer for these settings. Throws when they are half given, which stops the start. */
export function startMail(env: Env): Mailer {
  const settings = mailSettings(env);
  return settings ? smtpMailer(settings) : noMailer;
}
