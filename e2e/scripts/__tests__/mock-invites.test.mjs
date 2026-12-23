// The mock invite routes must answer what the real ones answer, or the journeys prove nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INVITE_TOKENS } from '../../mock-api/invite-tokens.ts';
import { answerInviteOpen, readInvites } from '../../mock-api/invites.ts';
import {
  acceptedInvite,
  cancelInvite,
  landingOf,
  openInvite,
  resendInvite,
  sendInvites,
} from '../../mock-api/invites-rules.ts';
import { INVITE_FIXTURES, seedPeople } from '../../mock-api/people-data.ts';
import { deactivatePerson, reactivatePerson, updatePerson } from '../../mock-api/people-rules.ts';

const NOW = '2026-12-01T10:00:00.000Z';
const at = (ms) => new Date(Date.parse(NOW) + ms).toISOString();
const MINUTE = 60_000;
const WEEK = 7 * 24 * 60 * MINUTE;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const UNIT = id(900);
const held = (role) => ({ role, sources: ['manual'] });

function person(n, name, overrides = {}) {
  return {
    id: id(n),
    email: `${name.toLowerCase()}@example.org`,
    displayName: name,
    status: 'active',
    hasSignedIn: true,
    source: 'manual',
    roles: [],
    createdAt: NOW,
    updatedAt: NOW,
    deactivatedAt: null,
    invite: null,
    ...overrides,
  };
}

const IT = id(1);
const ADMIN = id(2);
const MANAGER = id(3);
const BY_HAND = id(5);

const organisation = () => [
  person(1, 'Ita', { roles: [held('it_admin')] }),
  person(2, 'Ada', { roles: [held('admin')] }),
  person(3, 'Mona', { roles: [held('manager')] }),
  person(4, 'Pat'),
  person(5, 'Ines', { status: 'invited', hasSignedIn: false }),
];

function scene(actorId = ADMIN, overrides = {}) {
  return {
    people: organisation(),
    actorId,
    permission: 'people.manage',
    now: NOW,
    mail: 'sent',
    webUrl: 'http://lms.test',
    links: new Map(),
    hasUnit: (unit) => unit === UNIT,
    ...overrides,
  };
}

const invite = (inScene, emails, extra = {}) => sendInvites(inScene, { emails, ...extra });
const tokenOf = (link) => link.split('/invite/')[1];
const stored = (inScene, email) => inScene.people.find((candidate) => candidate.email === email);

test('a new address becomes an invited person who holds an invite for seven days', () => {
  const s = scene();
  const { results } = invite(s, ['new@example.com']);

  assert.deepEqual(
    results.map(({ personId: _id, ...rest }) => rest),
    [{ email: 'new@example.com', outcome: 'invited', mail: 'sent' }],
  );
  const added = stored(s, 'new@example.com');
  assert.equal(added.status, 'invited');
  assert.equal(added.displayName, null);
  assert.deepEqual(added.invite, { sentAt: NOW, expiresAt: at(WEEK), sendCount: 1, mail: 'sent' });
});

test('addresses are trimmed, lower-cased and counted once; an empty entry gets no result', () => {
  const { results } = invite(scene(), [' New@Example.com ', 'new@example.com', '', '   ']);
  assert.deepEqual(
    results.map((result) => [result.email, result.outcome]),
    [['new@example.com', 'invited']],
  );
});

test('each address gets its own outcome, in the order given', () => {
  const { results } = invite(scene(), ['not an address', 'pat@example.org', 'new@example.com']);
  assert.deepEqual(
    results.map((result) => [result.email, result.outcome]),
    [
      ['not an address', 'invalid'],
      ['pat@example.org', 'already_member'],
      ['new@example.com', 'invited'],
    ],
  );
  assert.equal(results[1].personId, id(4));
  assert.equal(results[0].personId, undefined);
});

test('a deactivated person is told apart, with whether they signed in before and whether the inviter may reactivate them', () => {
  const gone = { status: 'deactivated', deactivatedAt: NOW };
  const people = [
    ...organisation(),
    person(6, 'Gus', gone),
    person(7, 'Nia', { ...gone, hasSignedIn: false }),
    person(8, 'Bo', { ...gone, roles: [held('it_admin')] }),
  ];
  const emails = ['gus@example.org', 'nia@example.org', 'bo@example.org', 'pat@example.org'];
  const marksOf = ({ deactivated, hasSignedIn, canReactivate }) => [
    deactivated,
    hasSignedIn,
    canReactivate,
  ];

  const byAdmin = invite(scene(ADMIN, { people }), emails).results.map(marksOf);
  const byItAdmin = invite(scene(IT, { people }), emails).results.map(marksOf);

  const NOTHING = [undefined, undefined, undefined];
  assert.deepEqual(byAdmin, [
    [true, true, true],
    [true, false, true],
    [true, true, false],
    NOTHING,
  ]);
  assert.deepEqual(byItAdmin[2], [true, true, true]);
});

for (const mail of ['not_configured', 'failed']) {
  test(`the link comes back when the mail is ${mail}, and it opens`, () => {
    const s = scene(ADMIN, { mail });
    const [result] = invite(s, ['new@example.com']).results;

    assert.equal(result.mail, mail);
    assert.match(result.link, /^http:\/\/lms\.test\/invite\/mock-/);
    assert.deepEqual(openInvite(s.links, tokenOf(result.link), NOW), {
      organisationName: 'Harbour Training',
      email: 'new@example.com',
      landing: '/',
    });
  });
}

test('no link comes back when the mail went out', () => {
  const [result] = invite(scene(), ['new@example.com']).results;
  assert.equal('link' in result, false);
});

test('the role is given, and the page behind the link lands in the admin area', () => {
  const s = scene(ADMIN, { mail: 'not_configured' });
  const [result] = invite(s, ['new@example.com'], { role: 'manager' }).results;

  assert.deepEqual(stored(s, 'new@example.com').roles, [held('manager')]);
  assert.equal(openInvite(s.links, tokenOf(result.link), NOW).landing, '/admin');
});

test('a role above the inviter refuses the whole request and adds nobody', () => {
  const s = scene();
  const outcome = invite(s, ['new@example.com'], { role: 'it_admin' });
  assert.deepEqual(outcome, { ok: false, refused: 'role_above_actor' });
  assert.equal(s.people.length, organisation().length);
});

test('a role from someone who may not give roles refuses the whole request', () => {
  const s = scene(MANAGER);
  assert.deepEqual(invite(s, ['new@example.com'], { role: 'manager' }), {
    ok: false,
    refused: 'not_allowed',
  });
});

test('a unit that is not there refuses the whole request and adds nobody', () => {
  const s = scene();
  assert.deepEqual(invite(s, ['new@example.com'], { unitId: id(901) }), {
    ok: false,
    refused: 'unit_not_found',
  });
  assert.equal(s.people.length, organisation().length);
  assert.equal(invite(s, ['new@example.com'], { unitId: UNIT }).ok, true);
});

function invited(overrides = {}) {
  const s = scene(ADMIN, { mail: 'not_configured', ...overrides });
  const [result] = invite(s, ['new@example.com']).results;
  return { s, result, token: result.link === undefined ? undefined : tokenOf(result.link) };
}

test('a resend within a minute of a mail that went out is refused, and says when the next one is allowed', () => {
  const { s, result } = invited({ mail: 'sent' });
  const outcome = resendInvite({ ...s, now: at(MINUTE - 1) }, result.personId);
  assert.deepEqual(outcome, { ok: false, refused: 'too_soon', nextResendAt: at(MINUTE) });
});

// Nothing was mailed either way, so there is nobody a second mail could pester.
for (const mail of ['failed', 'not_configured']) {
  test(`a resend goes at once when the mail before it was ${mail}, and the answer asks for no wait`, () => {
    const { s, result } = invited({ mail });

    const outcome = resendInvite(s, result.personId);

    assert.equal(outcome.ok, true);
    assert.deepEqual(
      {
        mail: outcome.answer.mail,
        sentAt: outcome.answer.sentAt,
        next: outcome.answer.nextResendAt,
      },
      { mail, sentAt: NOW, next: NOW },
    );
    assert.equal(stored(s, result.email).invite.sendCount, 2);
  });
}

test('a resend makes a new link, counts it, and the old link stops working', () => {
  const { s, result, token } = invited();
  const later = { ...s, now: at(MINUTE) };

  const outcome = resendInvite(later, result.personId);

  assert.equal(outcome.ok, true);
  assert.deepEqual(
    { ...outcome.answer, link: undefined },
    { mail: 'not_configured', link: undefined, sentAt: at(MINUTE), nextResendAt: at(MINUTE) },
  );
  assert.equal(stored(s, 'new@example.com').invite.sendCount, 2);
  assert.equal(openInvite(s.links, token, at(MINUTE)), undefined);
  assert.equal(openInvite(s.links, tokenOf(outcome.answer.link), at(MINUTE)).email, result.email);
});

test('a resend works on an invite that ran out', () => {
  const { s, result } = invited();
  assert.equal(resendInvite({ ...s, now: at(2 * WEEK) }, result.personId).ok, true);
});

test('there is no invite to send again or cancel for someone who has signed in', () => {
  const s = scene();
  assert.deepEqual(resendInvite(s, id(4)), { ok: false, refused: 'no_invite' });
  assert.deepEqual(cancelInvite(s, id(4)), { ok: false, refused: 'no_invite' });
});

test('a resend gives someone added by hand their first invite; there was none to cancel', () => {
  const s = scene();
  assert.deepEqual(cancelInvite(s, BY_HAND), { ok: false, refused: 'no_invite' });
  const sent = resendInvite(s, BY_HAND);
  assert.equal(sent.ok, true);
  assert.equal(s.people.find((one) => one.id === BY_HAND).invite.sendCount, 1);
});

test('an invite to the address of someone still waiting invites them', () => {
  const s = scene();
  const { results } = sendInvites(s, { emails: ['ines@example.org'], role: 'manager' });
  assert.deepEqual(results, [
    { email: 'ines@example.org', outcome: 'invited', personId: BY_HAND, mail: 'sent' },
  ]);
  assert.deepEqual(
    s.people.find((one) => one.id === BY_HAND).roles.map((given) => given.role),
    ['manager'],
  );
  const again = sendInvites({ ...s, now: at(MINUTE - 1) }, { emails: ['ines@example.org'] });
  assert.equal(again.results[0].outcome, 'already_member');
});

test('cancel, reactivate, resend: the person is invited again with a first link', () => {
  const { s, result, token } = invited();
  cancelInvite(s, result.personId);
  reactivatePerson(s, result.personId);
  const target = s.people.find((one) => one.id === result.personId);
  assert.equal(target.invite, null);
  assert.equal(resendInvite(s, result.personId).ok, true);
  assert.equal(target.invite.sendCount, 1);
  assert.equal(openInvite(s.links, token, NOW), undefined);
});

test('deactivating by hand ends the invite, and reactivating does not bring it back', () => {
  const { s, result, token } = invited();
  deactivatePerson(s, result.personId);
  reactivatePerson(s, result.personId);
  assert.equal(s.people.find((one) => one.id === result.personId).invite, null);
  assert.equal(openInvite(s.links, token, NOW), undefined);
});

test('a changed address stops the link, and the invite can be sent again at once', () => {
  const { s, result, token } = invited();
  updatePerson(s, result.personId, { email: 'moved@example.org' });
  assert.equal(openInvite(s.links, token, NOW), undefined);
  assert.equal(resendInvite({ ...s, now: at(1000) }, result.personId).ok, true);
});

test('an unknown person is not found, and an IT admin is out of an admin’s reach', () => {
  const s = scene();
  assert.equal(resendInvite(s, id(99)).refused, 'not_found');
  assert.equal(cancelInvite(s, id(99)).refused, 'not_found');
  assert.equal(resendInvite(s, IT).refused, 'above_actor');
});

test('cancel deactivates the person, ends the invite and the link', () => {
  const { s, result, token } = invited();

  const outcome = cancelInvite(s, result.personId);

  assert.equal(outcome.ok, true);
  assert.equal(outcome.person.status, 'deactivated');
  assert.equal(outcome.person.invite, null);
  assert.equal(openInvite(s.links, token, NOW), undefined);
  assert.deepEqual(resendInvite(s, result.personId), { ok: false, refused: 'no_invite' });
});

test('a link stops working when it runs out, and when the person has signed in', () => {
  const { s, token } = invited();
  assert.equal(openInvite(s.links, token, at(WEEK)), undefined);
  Object.assign(stored(s, 'new@example.com'), { status: 'active', hasSignedIn: true });
  assert.equal(openInvite(s.links, token, NOW), undefined);
});

test('only a link the person came in through is told apart as accepted', () => {
  const { s, token } = invited();
  assert.equal(acceptedInvite(s.links, token), false);
  assert.equal(acceptedInvite(s.links, 'never-made'), false);
  Object.assign(stored(s, 'new@example.com'), { status: 'active', hasSignedIn: true });
  assert.equal(acceptedInvite(s.links, token), true);
});

test('the landing is the admin area for any role that gives a permission', () => {
  assert.equal(landingOf([]), '/');
  assert.equal(landingOf(['learner']), '/');
  for (const role of ['it_admin', 'admin', 'author', 'manager', 'auditor']) {
    assert.equal(landingOf([role]), '/admin');
  }
});

test('the two links that always work answer, and every other token answers 404 alike', () => {
  assert.equal(answerInviteOpen(`/invites/open/${INVITE_TOKENS.learner}`).body.landing, '/');
  assert.equal(answerInviteOpen(`/invites/open/${INVITE_TOKENS.admin}`).body.landing, '/admin');
  const stale = answerInviteOpen(`/invites/open/${INVITE_TOKENS.stale}`);
  const unknown = answerInviteOpen('/invites/open/anything-else');
  assert.deepEqual(answerInviteOpen('/invites/open/%'), unknown);
  assert.equal(stale.status, 404);
  assert.deepEqual(stale, unknown);
});

test('the body is read the way the real shape reads it', () => {
  const ok = (body) => readInvites(body).ok;
  assert.equal(ok({ emails: ['a@example.com'] }), true);
  assert.equal(ok({ emails: ['not an address'], role: 'manager', unitId: UNIT }), true);
  assert.equal(ok({ emails: [] }), false);
  assert.equal(ok({}), false);
  assert.equal(ok({ emails: Array(101).fill('a@example.com') }), false);
  assert.equal(ok({ emails: ['a'.repeat(1001)] }), false);
  assert.equal(ok({ emails: ['a@example.com'], role: 'learner' }), false);
  assert.equal(ok({ emails: ['a@example.com'], unitId: 'sales' }), false);
  assert.equal(ok({ emails: ['a@example.com'], displayName: 'A' }), false);
});

test('the organisation starts with one invite in each state the list draws', () => {
  const now = Date.parse(NOW);
  const byId = new Map(seedPeople(now).map((candidate) => [candidate.id, candidate]));
  const state = (key) => byId.get(INVITE_FIXTURES[key]);

  for (const key of Object.keys(INVITE_FIXTURES)) {
    assert.equal(state(key).status, 'invited', key);
  }
  assert.equal(state('sent').invite.mail, 'sent');
  assert.equal(state('mailFailed').invite.mail, 'failed');
  assert.equal(state('linkOnly').invite.mail, 'not_configured');
  assert.ok(state('expired').invite.expiresAt < NOW);
  assert.ok(state('sent').invite.expiresAt > NOW);
});
