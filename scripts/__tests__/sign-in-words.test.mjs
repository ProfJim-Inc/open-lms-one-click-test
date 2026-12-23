import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { formatMessage, readMessages } from './theme-messages.mjs';

const messages = readMessages(
  'deploy/keycloak/themes/open-lms/login/messages/messages_en.properties',
);
const say = (key) => formatMessage(messages.get(key) ?? key);

const says = (what, words) =>
  test(what, () => {
    for (const [key, text] of Object.entries(words)) {
      assert.equal(say(key), text, key);
    }
  });

// Keycloak cleans this message, so it has plain tags only: no attribute, nothing to strip.
test("the head of every page is the web app's own sign-in heading, after the name or logo", () => {
  const copy = readFileSync('apps/web/app/admin/_entry/copy.ts', 'utf8');
  const [top, end, lead, product] = ['titleTop', 'titleEnd', 'lead', 'product'].map(
    (key) => copy.match(new RegExp(`^  ${key}: '(.*)',`, 'm'))?.[1],
  );
  assert.equal(
    formatMessage(messages.get('loginTitleHtml'), ['Northwind']),
    `<b>Northwind <small>${product}</small></b><p>${top}<br>${end}</p><p>${lead}</p>`,
  );
});

says('the field asks for the email the page before asked for, and still takes a username', {
  usernameOrEmail: 'Work email or username',
});

// Beside the name on the code page: it opens the sign-in page from the beginning. Keycloak uses the
// same words for the tip and for the name a screen reader says.
says('the round arrow says what it does', { restartLoginTooltip: 'Start again' });

says('a person who forgot the password can ask for a link', {
  doForgotPassword: 'Forgot password?',
  emailForgotTitle: 'Forgot your password?',
  emailInstruction: "Enter your email and we'll send you a link to create a new one.",
  emailInstructionUsername: "Enter your username and we'll send you a link to create a new one.",
  backToLogin: 'Back to sign in',
});

test('asking for a link never tells whether the address has an account', () => {
  assert.equal(say('emailSentMessage'), 'If this address has an account, a link is on its way.');
});

says('the page for a new password asks for it twice, in plain words', {
  updatePasswordTitle: 'Create a new password',
  resetPasswordMessage: "Use a password you don't use anywhere else.",
  passwordNew: 'New password',
  passwordConfirm: 'New password again',
  logoutOtherSessions: 'Sign out on my other devices',
});

// Keycloak ends every account change on this page, so it cannot name the password.
says('the last page is true for any account change', {
  accountUpdatedTitle: 'Your account is updated',
  accountUpdatedMessage: 'Your changes are saved. Go back to the LMS and sign in.',
  backToApplication: 'Go to the LMS',
});

says('a link that no longer works says what to do next', {
  expiredActionMessage:
    'This page or link has expired or was already used. Please start again from the sign-in page.',
  expiredActionTokenNoSessionMessage:
    'This link has expired or was already used. If you still need it, ask for a new one from the sign-in page.',
  expiredActionTokenSessionExistsMessage:
    'This link has expired or was already used. Sign in, or ask for a new link.',
  resetCredentialNotAllowedMessage:
    "Your password can't be reset here. Ask whoever looks after sign-in for help.",
});

// The reset flow names these two keys; Keycloak has no words for them and would show the key.
says('a person whose password cannot be reset here learns why', {
  resetOtherSignInMessage:
    "You sign in through your school or company, so your password can't be reset here. If you were invited and haven't created a password yet, use the link in your invite.",
  resetAdminWithoutCodeMessage:
    'Your account needs a one-time code before its password can be reset here. Ask whoever looks after sign-in for help.',
});

test('instructions name the button that is on the page', () => {
  assert.equal(say('doSubmit'), 'Continue');
  for (const key of ['loginTotpStep3', 'verifyOAuth2DeviceUserCode']) {
    assert.match(say(key), /select Continue\b/, key);
  }
  for (const [key] of messages) {
    assert.doesNotMatch(say(key), /\bSubmit\b/, key);
  }
});

test('every apostrophe is doubled, or Java drops it and may hide a value', () => {
  for (const [key, raw] of messages) {
    assert.doesNotMatch(raw.replaceAll("''", ''), /'/, key);
  }
});
