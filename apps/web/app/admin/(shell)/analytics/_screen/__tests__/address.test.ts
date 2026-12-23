import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_PATH,
  analyticsHref,
  analyticsSearchRefused,
  coursesApiQuery,
  parseAnalyticsState,
  summaryApiQuery,
  teamsApiQuery,
} from '../address';

const TEAM = 'aaaaaaaa-0000-4000-8000-000000000001';
const USUAL = { days: '30', team: null, q: null, after: null } as const;

describe('the address of the analytics page', () => {
  it('shows the last 30 days and the first page of courses when it says nothing', () => {
    expect(parseAnalyticsState({})).toEqual(USUAL);
    expect(analyticsHref(USUAL)).toBe(ANALYTICS_PATH);
  });

  it('gives back the state it was made from', () => {
    const state = { days: '90', team: TEAM, q: 'price & value', after: 'abc' } as const;
    const params = new URL(analyticsHref(state), 'http://lms.test').searchParams;
    expect(parseAnalyticsState(Object.fromEntries(params))).toEqual(state);
  });

  it.each(['14', '7.0', ' 7', '', 'all'])('drops the period %j, which the API refuses', (days) => {
    expect(parseAnalyticsState({ days }).days).toBe('30');
  });

  it('drops a search the API would refuse, and says so', () => {
    const params = { q: 'a'.repeat(101) };
    expect(parseAnalyticsState(params).q).toBeNull();
    expect(analyticsSearchRefused(params)).toBe(true);
    expect(analyticsSearchRefused({ q: 'price' })).toBe(false);
  });

  it('asks the API for one page of courses in its own words', () => {
    expect(coursesApiQuery(USUAL)).toBe('limit=8');
    expect(coursesApiQuery({ q: 'price', team: TEAM, after: 'abc' })).toBe(
      `search=price&unit=${TEAM}&cursor=abc&limit=8`,
    );
  });

  it('asks for the numbers of one team, and the teams under it', () => {
    expect(summaryApiQuery({ days: '7', team: TEAM })).toBe(`days=7&unit=${TEAM}`);
    expect(teamsApiQuery(TEAM, { after: null, limit: 8 })).toBe(`parentId=${TEAM}&limit=8`);
    expect(teamsApiQuery(null, { after: 'x', limit: 100 })).toBe('cursor=x&limit=100');
  });

  it('drops a team that is not an id', () => {
    expect(parseAnalyticsState({ team: 'sales' }).team).toBeNull();
  });
});
