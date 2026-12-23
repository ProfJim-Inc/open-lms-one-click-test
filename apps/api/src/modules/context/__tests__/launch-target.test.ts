import { describe, expect, it } from 'vitest';
import { launchTargetOf } from '../launch-target.js';

const COACH = {
  kind: 'coach',
  contentUrl: 'https://coach.example.test',
  launchTargetId: 'coach-profile-7',
} as const;
const ROLEPLAY = {
  kind: 'roleplay',
  contentUrl: 'https://roleplay.example.test',
  launchTargetId: 'agent-42',
} as const;

describe('launchTargetOf', () => {
  it('opens a coach at its session page, embedded', () => {
    expect(launchTargetOf(COACH)).toEqual({
      kind: 'coach',
      launchUrl: 'https://coach.example.test/session/coach-profile-7?embed=true',
      audience: 'https://coach.example.test',
      targetId: 'coach-profile-7',
    });
  });

  it('opens a roleplay at its agent page, embedded', () => {
    expect(launchTargetOf(ROLEPLAY)).toEqual({
      kind: 'roleplay',
      launchUrl: 'https://roleplay.example.test/i/agent-42?embed=true',
      audience: 'https://roleplay.example.test',
      targetId: 'agent-42',
    });
  });

  it.each([
    ['a trailing slash', 'https://coach.example.test/', 'https://coach.example.test'],
    ['a path', 'https://e.test/coach', 'https://e.test/coach'],
    ['a path that ends in slashes', 'https://e.test/coach//', 'https://e.test/coach'],
    ['a port', 'http://localhost:3000', 'http://localhost:3000'],
  ])('builds the address under a server given with %s', (_, contentUrl, base) => {
    const target = launchTargetOf({ ...COACH, contentUrl });
    expect(target?.launchUrl).toBe(`${base}/session/coach-profile-7?embed=true`);
  });

  // The verifier compares `aud` with its own origin, whatever path the server sits under.
  it('names only the origin as the audience', () => {
    const target = launchTargetOf({ ...COACH, contentUrl: 'https://e.test:8443/coach/' });
    expect(target?.audience).toBe('https://e.test:8443');
  });

  // The packet never goes in the address: only the fixed `embed` flag is ever added.
  it('drops a query or fragment stored with the server address', () => {
    const target = launchTargetOf({ ...COACH, contentUrl: 'https://e.test/coach?token=x#y' });
    expect(target?.launchUrl).toBe('https://e.test/coach/session/coach-profile-7?embed=true');
  });

  it.each([
    ['a link', { kind: 'link', contentUrl: 'https://example.test/page', launchTargetId: null }],
    ['a video', { kind: 'video', contentUrl: 'https://example.test/v', launchTargetId: null }],
    ['a course with no content', { kind: null, contentUrl: null, launchTargetId: null }],
    ['a coach with no target id', { ...COACH, launchTargetId: null }],
    ['a coach with no address', { ...COACH, contentUrl: null }],
    ['a coach whose address cannot be read', { ...COACH, contentUrl: 'https://' }],
  ] as const)('has no target for %s', (_, course) => {
    expect(launchTargetOf(course)).toBeUndefined();
  });
});
