// The one accessibility finding the journeys set aside must stay that one: a control the sticky
// top bar runs through. Anything else that is too small has to keep failing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutByBar } from '../../helpers/under-bar.ts';

// The phone's bar: stuck to the top of the window, 56px tall.
const BAR = { top: 0, bottom: 56 };
const box = (top, height) => ({ top, bottom: top + height });

test('a control the bar runs through is set aside, however little of it is hidden', () => {
  assert.equal(cutByBar(box(54, 24), BAR), true);
  assert.equal(cutByBar(box(34, 24), BAR), true);
  assert.equal(cutByBar(box(55.5, 24), BAR), true);
});

test('so is one the top of the window runs through, the rest of it lying under the bar', () => {
  assert.equal(cutByBar(box(-9.5, 24), BAR), true);
  assert.equal(cutByBar(box(-23, 24), BAR), true);
});

test('a control scrolled wholly out of the window is not set aside', () => {
  assert.equal(cutByBar(box(-24, 24), BAR), false);
  assert.equal(cutByBar(box(-300, 24), BAR), false);
});

test('a control wholly below the bar is still a finding, small or not', () => {
  assert.equal(cutByBar(box(56, 24), BAR), false);
  assert.equal(cutByBar(box(300, 16), BAR), false);
});

test('a control wholly under the bar is not set aside: none of it shows, so the bar did not cut it', () => {
  assert.equal(cutByBar(box(10, 24), BAR), false);
  assert.equal(cutByBar(box(32, 24), BAR), false);
});

test('with no bar stuck to the top, nothing is set aside', () => {
  assert.equal(cutByBar(box(54, 24), null), false);
  assert.equal(cutByBar(box(0, 16), null), false);
});
