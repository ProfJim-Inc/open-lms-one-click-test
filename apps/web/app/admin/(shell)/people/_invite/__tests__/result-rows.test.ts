import type { InviteResult } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { PERSON_ID } from '../../../../../../test/people';
import { FAILED_AGAIN } from '../../_copy/invites';
import { afterResend, hasLinks, needsAccount, rowOf, summaryOf } from '../result-rows';

const LINK = 'https://lms.test/invite/one-time-part';
const result = (changes: Partial<InviteResult>): InviteResult => ({
  email: 'ana@example.com',
  outcome: 'invited',
  personId: PERSON_ID,
  ...changes,
});
const SENT = result({ mail: 'sent' });
const TO_COPY = result({ mail: 'not_configured', link: LINK });
const FAILED = result({ mail: 'failed', link: LINK });
const MEMBER = result({ outcome: 'already_member' });
const DEACTIVATED = result({ outcome: 'already_member', deactivated: true });
const INVALID = result({ outcome: 'invalid', email: 'ana@', personId: undefined });

describe('one line per address', () => {
  it.each([
    ['mail went out', SENT, { status: 'sent', link: null, personId: null }],
    ['mail is not set up', TO_COPY, { status: 'link', link: LINK, personId: null }],
    ['the mail failed', FAILED, { status: 'failed', link: LINK, personId: PERSON_ID }],
    ['they are a member already', MEMBER, { status: 'member', link: null, personId: null }],
    ['they are deactivated', DEACTIVATED, { status: 'deactivated', link: null, personId: null }],
    // Not deactivated: an API that says no is the same as one that says nothing.
    [
      'they are a member, said in full',
      result({ ...MEMBER, deactivated: false }),
      { status: 'member' },
    ],
    ['it is not an address', INVALID, { status: 'invalid', link: null, personId: null }],
    // A newer API could leave these out; the line still says what is known.
    ['an invite with nothing about its mail', result({}), { status: 'sent', link: null }],
    [
      'no mail set up and no link',
      result({ mail: 'not_configured' }),
      { status: 'link', link: null },
    ],
    [
      'a failed mail and no person',
      result({ mail: 'failed', personId: undefined }),
      {
        status: 'failed',
        personId: null,
      },
    ],
  ])('when %s', (_what, given, row) => {
    expect(rowOf(given)).toMatchObject({ email: given.email, ...row });
  });
});

describe('the way back for a deactivated person', () => {
  const gone = (marks: Partial<InviteResult>) => rowOf({ ...DEACTIVATED, ...marks }).wayBack;

  it.each([
    ['never signed in', { hasSignedIn: false, canReactivate: true }, 'reactivate_then_invite'],
    ['signed in before', { hasSignedIn: true, canReactivate: true }, 'reactivate'],
    ['is not theirs to change', { hasSignedIn: false, canReactivate: false }, 'ask'],
    ['is not theirs to change either', { hasSignedIn: true, canReactivate: false }, 'ask'],
    // Never advice the one asking may be unable to follow: an answer that does not say is a no.
    ['came with nothing said about who may', { hasSignedIn: true }, 'ask'],
  ])('for someone who %s', (_who, marks, wayBack) => {
    expect(gone(marks)).toBe(wayBack);
  });

  it.each([
    ['a member who is not deactivated', { ...MEMBER, hasSignedIn: true, canReactivate: true }],
    ['someone invited', SENT],
    ['what is not an address', INVALID],
  ])('is not said of %s', (_who, result) => {
    expect(rowOf(result).wayBack).toBeNull();
  });
});

describe('the summary line', () => {
  it.each([
    [[SENT, SENT, SENT, MEMBER], '3 invited, 1 already a member'],
    [[SENT], '1 invited'],
    [[FAILED, FAILED], '2 invited'],
    [[TO_COPY, TO_COPY], '2 invited. No email was sent.'],
    [[TO_COPY, MEMBER, INVALID], '1 invited, 1 already a member, 1 not valid. No email was sent.'],
    [[MEMBER, MEMBER], '2 already members'],
    [[INVALID], '1 not valid'],
    [[DEACTIVATED], '1 deactivated'],
    [[SENT, MEMBER, DEACTIVATED, DEACTIVATED], '1 invited, 1 already a member, 2 deactivated'],
    [[SENT, MEMBER, MEMBER, INVALID, INVALID], '1 invited, 2 already members, 2 not valid'],
    [[], 'No one was invited'],
  ])('reads %#', (results, summary) => {
    expect(summaryOf(results)).toBe(summary);
  });
});

describe('the line about sign-in accounts', () => {
  it.each([
    ['someone new was invited', [SENT, MEMBER], undefined, true],
    ['the install does not make accounts', [SENT], false, true],
    ['the install made their accounts', [SENT, MEMBER], true, false],
    ['nobody new was invited', [MEMBER, INVALID], undefined, false],
  ])('when %s', (_what, results, makesAccounts, shown) => {
    expect(needsAccount(results, makesAccounts)).toBe(shown);
  });
});

describe('links to pass on by hand', () => {
  it.each([
    [[SENT, MEMBER, INVALID], false],
    [[SENT, TO_COPY], true],
    [[FAILED], true],
  ])('says whether any line holds one: %#', (results, links) => {
    expect(hasLinks(results.map(rowOf))).toBe(links);
  });
});

describe('a line after its invite was sent again', () => {
  const NEW_LINK = 'https://lms.test/invite/second-part';
  const failed = rowOf(FAILED);

  it('reads as sent, with no link left to copy, once the mail went out', () => {
    expect(afterResend(failed, { kind: 'sent' })).toEqual({
      email: FAILED.email,
      status: 'sent',
      wayBack: null,
      link: null,
      personId: null,
      note: null,
    });
  });

  it('holds the new link when the mail failed again, and can be sent again', () => {
    const row = afterResend(failed, { kind: 'link', link: NEW_LINK, because: 'failed' });
    expect(row).toMatchObject({ status: 'failed', link: NEW_LINK, personId: PERSON_ID });
    expect(row.note).toBe(FAILED_AGAIN);
  });

  it('is a link to copy when mail is not set up', () => {
    const row = afterResend(failed, { kind: 'link', link: NEW_LINK, because: 'not_configured' });
    expect(row).toMatchObject({ status: 'link', link: NEW_LINK, personId: null, note: null });
  });

  it('keeps what it had and says why, when nothing was sent', () => {
    const row = afterResend(failed, { kind: 'said', text: 'Wait a moment.', reload: false });
    expect(row).toEqual({ ...failed, note: 'Wait a moment.' });
  });
});
