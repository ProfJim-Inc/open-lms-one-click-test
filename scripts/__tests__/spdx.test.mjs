import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALLOWED_LICENSES } from '../allowed-licenses.mjs';
import { spdxAllowed } from '../spdx.mjs';

const ALLOWED = new Set(['MIT', 'Apache-2.0', 'AGPL-3.0-only']);

test('a single allowed licence passes', () => assert.equal(spdxAllowed('MIT', ALLOWED), true));
test('a single unknown licence fails', () =>
  assert.equal(spdxAllowed('LicenseRef-Proprietary', ALLOWED), false));
test('OR passes when one side is allowed', () =>
  assert.equal(spdxAllowed('MIT OR LicenseRef-Proprietary', ALLOWED), true));
test('AND fails when one side is not allowed', () =>
  assert.equal(spdxAllowed('AGPL-3.0-only AND LicenseRef-Proprietary', ALLOWED), false));
test('AND passes when both sides are allowed', () =>
  assert.equal(spdxAllowed('(MIT AND Apache-2.0)', ALLOWED), true));
test('AND binds tighter than OR', () =>
  assert.equal(spdxAllowed('LicenseRef-X OR MIT AND Apache-2.0', ALLOWED), true));
test('parentheses group', () =>
  assert.equal(spdxAllowed('(LicenseRef-X OR MIT) AND LicenseRef-Y', ALLOWED), false));
test('a WITH exception keeps the base licence', () =>
  assert.equal(spdxAllowed('Apache-2.0 WITH LLVM-exception', ALLOWED), true));
test('the project allow-list accepts OFL-1.1 fonts', () =>
  assert.equal(spdxAllowed('OFL-1.1', ALLOWED_LICENSES), true));
