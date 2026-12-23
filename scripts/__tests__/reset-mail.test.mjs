import { strict as assert } from 'node:assert';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { render } from './freemarker-stand-in.mjs';
import { inviteLook } from './invite-template.mjs';
import { formatMessage, readMessages } from './theme-messages.mjs';

const EMAIL = 'deploy/keycloak/themes/open-lms/email';
const read = (file) => readFileSync(`${EMAIL}/${file}`, 'utf8');
const messages = () => readMessages(`${EMAIL}/messages/messages_en.properties`);
const LINK = 'https://auth.example.org/realms/lms/login-actions/action-token?key=abc&client_id=web';

// Keycloak's own formatter: minutes in, the largest whole unit out.
function lifetime(minutes) {
  const [count, unit] = minutes % 60 ? [minutes, 'minute'] : [minutes / 60, 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** What Keycloak gives the password-reset templates. */
function mail(part, { name = 'Harbour School', email = 'ada@example.com', ...given } = {}) {
  const words = messages();
  return render(read(`${part}/password-reset.ftl`), {
    link: LINK,
    linkExpiration: 30,
    linkExpirationFormatter: lifetime,
    locale: { language: 'en' },
    realmName: name,
    user: { email },
    msg: (key, ...values) => formatMessage(words.get(key) ?? key, values),
    ...given,
  });
}

const FOOTER = [
  'This is an automated message. Please do not reply.',
  "If you didn't request this, you can ignore this email. Your password won't change.",
];
const MESSAGE = 'We received a request to reset the password for your learning platform account.';

/** What a person can read in the HTML: no tags, attributes, comments or styles. */
const visible = (html) =>
  html.replace(/<style>[^]*?<\/style>|<!--[^]*?-->/g, '').replace(/<[^>]*>/g, ' ');

const wordsFor = (email) => ({
  title: 'Reset your password',
  preheader: 'Create a new password.',
  greeting: 'Hi there,',
  message: { before: MESSAGE },
  details: [],
  button: 'Create a new password',
  signIn: `This is for ${email}.`,
  expires: 'This link works for 30 minutes, once.',
  fallback: { question: 'Button not working?', link: 'Open this link' },
  footer: FOOTER,
});

test('the reset email is the invite email with other words, to the last character', () => {
  // It differs? Make the same change in email/html/password-reset.ftl as in invite-html.ts.
  assert.equal(mail('html').trim(), inviteLook(wordsFor('ada@example.com'), LINK).trim());
});

test('an address or a link cannot put markup in the email', () => {
  const email = `"<i>x</i>"@example.com`;
  const link = 'https://auth.example.org/?a="><script>&b=1';
  const html = mail('html', { email, link });
  assert.equal(html.trim(), inviteLook(wordsFor(email), link).trim());
  assert.doesNotMatch(html, /<script|<i>/);
  assert.doesNotMatch(read('html/password-reset.ftl'), /no_esc|noautoesc|autoesc/);
});

// A server whose realm has no display name would show its internal name.
test('neither part gives the name of the realm', () => {
  for (const part of ['html', 'text']) {
    assert.doesNotMatch(mail(part, { name: 'Lms' }), /\bLms\b/);
    assert.doesNotMatch(read(`${part}/password-reset.ftl`), /realm/i);
  }
});

test('the words are the link: the HTML shows no address of a page', () => {
  const html = mail('html');
  assert.match(visible(html), /Button not working\?\s+Open this link/);
  assert.doesNotMatch(visible(html), /https?:/i);
  assert.equal(html.split('<a href="https://auth.example.org/').length, 3);
});

test('the plain text says the same, with the link on a line of its own', () => {
  assert.equal(
    mail('text').trim(),
    [
      'Hi there,',
      MESSAGE,
      `Create a new password:\n${LINK}`,
      'This is for ada@example.com.\nThis link works for 30 minutes, once.',
      FOOTER.join(' '),
    ].join('\n\n'),
  );
});

test('the email gives the lifetime Keycloak set for the link', () => {
  for (const part of ['html', 'text']) {
    assert.match(mail(part, { linkExpiration: 60 }), /This link works for 1 hour, once\./);
    assert.match(mail(part, { linkExpiration: 5 }), /This link works for 5 minutes, once\./);
  }
});

test('the subject says what the email is for, without a value Keycloak would not fill in', () => {
  assert.equal(formatMessage(messages().get('passwordResetSubject')), 'Reset your password');
});

test('only the password reset is ours; every other email stays as Keycloak ships it', () => {
  assert.match(read('theme.properties'), /^parent=keycloak$/m);
  const files = globSync('**/*.*', { cwd: EMAIL }).map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(files.sort(), [
    'html/password-reset.ftl',
    'messages/messages_en.properties',
    'text/password-reset.ftl',
    'theme.properties',
  ]);
  for (const [key, raw] of messages()) {
    assert.match(key, /^passwordReset/);
    assert.doesNotMatch(raw.replaceAll("''", ''), /'/, key);
  }
});
