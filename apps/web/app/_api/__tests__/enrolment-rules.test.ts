// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { COURSE_ID } from '../../../test/courses';
import { aRule, RULE_ID } from '../../../test/enrolment-rules';
import { GROUP_ID } from '../../../test/groups';
import { createRule, deleteRule, dryRunRule, fetchRules } from '../enrolment-rules';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const RULES = `http://api.test/courses/${COURSE_ID}/enrolment-rules`;
const TARGET = { kind: 'group', groupId: GROUP_ID } as const;

function answering(status: number, body: unknown) {
  const send = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(body === null ? null : JSON.stringify(body), { status }),
  );
  const session = {
    token: 't',
    baseUrl: 'http://api.test',
    fetch: send as unknown as typeof fetch,
  };
  const sent = () => {
    const [url, init] = send.mock.calls[0] ?? [];
    return [init?.method, url, init?.body === undefined ? null : JSON.parse(String(init.body))];
  };
  return { session, sent };
}

describe('the enrolment rules API', () => {
  it('reads a page of rules with the query it is given', async () => {
    const page = { items: [aRule()], nextCursor: null };
    const { session, sent } = answering(200, page);
    expect(await fetchRules(COURSE_ID, 'limit=100', session)).toEqual({ ok: true, data: page });
    expect(sent()).toEqual(['GET', `${RULES}?limit=100`, null]);
  });

  it('counts with a dry run, which is not the address that saves', async () => {
    const counts = { people: 3, alreadyEnrolled: 1, wouldEnrol: 2 };
    const { session, sent } = answering(200, counts);
    expect(await dryRunRule(COURSE_ID, TARGET, session)).toEqual({ ok: true, data: counts });
    expect(sent()).toEqual(['POST', `${RULES}/dry-run`, { target: TARGET }]);
  });

  it('saves a rule and says whether it is new', async () => {
    const { session, sent } = answering(201, { ...aRule(), created: true });
    expect(await createRule(COURSE_ID, TARGET, session)).toMatchObject({ data: { created: true } });
    expect(sent()).toEqual(['POST', RULES, { target: TARGET }]);
  });

  it('deletes a rule, which is answered with no body', async () => {
    const { session, sent } = answering(204, null);
    expect(await deleteRule(COURSE_ID, RULE_ID, session)).toEqual({ ok: true, data: null });
    expect(sent()).toEqual(['DELETE', `${RULES}/${RULE_ID}`, null]);
  });
});
