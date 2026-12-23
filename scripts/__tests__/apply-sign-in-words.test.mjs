import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { formatMessage, readMessages } from './theme-messages.mjs';

const usual = readMessages(
  'deploy/keycloak/themes/open-lms/login/messages/messages_en.properties',
).get('loginTitleHtml');
const heading = (title, line) => `<b>{0} <small>LMS</small></b><p>${title}</p><p>${line}</p>`;
const USUAL_TITLE = 'Run interactive<br>learning that sticks';
const USUAL_LINE = 'Courses, people and results in one place';

// Runs the real script against a stand-in for the admin CLI that knows the texts in `saved`.
function run(t, settings, saved = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'words-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copyFileSync('deploy/keycloak/apply-sign-in-words.sh', join(dir, 'apply.sh'));
  writeFileSync(join(dir, 'saved.json'), JSON.stringify(saved, null, 2));
  writeFileSync(
    join(dir, 'kcadm.sh'),
    `#!/bin/bash
    echo "$1 $2" >> calls
    case "$1" in get) cat saved.json ;; create) cat > sent.json ;; esac
    `,
    { mode: 0o755 },
  );
  const { stdout, stderr, status } = spawnSync(
    'bash',
    ['-c', 'PATH="$PWD:$PATH" bash ./apply.sh'],
    {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, KC_CLI_PASSWORD: 'test-password', ...settings },
    },
  );
  assert.equal(status, 0, stderr);
  const sent = join(dir, 'sent.json');
  return {
    said: stdout.trim(),
    calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n'),
    sent: existsSync(sent) ? JSON.parse(readFileSync(sent, 'utf8')) : null,
  };
}

test('the words that are not set are the ones of the theme', (t) => {
  assert.equal(usual, heading(USUAL_TITLE, USUAL_LINE));
  const title = run(t, { LMS_SIGN_IN_TITLE: 'Welcome' });
  assert.equal(title.said, 'applied');
  assert.deepEqual(title.sent, {
    loginTitleHtml: heading('Welcome', USUAL_LINE),
    lmsSignInWords: 'on',
  });
  const line = run(t, { LMS_SIGN_IN_TEXT: 'For our stores', LMS_SIGN_IN_TITLE: '  ' });
  assert.equal(line.sent.loginTitleHtml, heading(USUAL_TITLE, 'For our stores'));
});

test('any plain text reaches the page as it was written', (t) => {
  const { sent } = run(t, { LMS_SIGN_IN_TITLE: ` Bo's & "Co" <b> {1} \\ ü\nnow ` });
  const shown = formatMessage(sent.loginTitleHtml, ['Northwind']);
  assert.equal(
    shown,
    heading('Bo&#39;s &amp; &#34;Co&#34; &lt;b&gt; &#123;1&#125; &#92; ü now', USUAL_LINE).replace(
      '{0}',
      'Northwind',
    ),
  );
});

test('nothing is written when nothing changes', (t) => {
  assert.deepEqual(run(t, {}).calls, ['get localization/en']);
  const saved = { loginTitleHtml: heading('Welcome', USUAL_LINE), lmsSignInWords: 'on' };
  const again = run(t, { LMS_SIGN_IN_TITLE: 'Welcome' }, saved);
  assert.deepEqual([again.said, again.calls], ['unchanged', ['get localization/en']]);
});

test('empty settings take only our own words off again', (t) => {
  const saved = { loginTitleHtml: heading('Welcome', USUAL_LINE), lmsSignInWords: 'on' };
  const off = run(t, { LMS_SIGN_IN_TITLE: '' }, saved);
  assert.equal(off.said, 'turned off');
  assert.deepEqual(off.calls.slice(1), [
    'delete localization/en/loginTitleHtml',
    'delete localization/en/lmsSignInWords',
  ]);
  const theirs = { loginTitleHtml: 'Hello' };
  for (const settings of [{}, { LMS_SIGN_IN_TITLE: 'Welcome' }]) {
    const { said, calls } = run(t, settings, theirs);
    assert.match(said, /^left alone: /);
    assert.equal(calls.length, 1);
  }
});
