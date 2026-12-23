import { describe, expect, it } from 'vitest';
import { ErrorCode } from '../../api.js';
import { ContextLaunchResponse } from '../context-launch.js';

const LAUNCH = {
  launchId: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03',
  launchUrl: 'https://coach.example.test/session/coach-profile-7?embed=true',
  signedPacket: 'eyJhbGciOiJFUzI1NiJ9.e30.c2ln',
};

const { launchId: _launchId, ...UNNAMED } = LAUNCH;

describe('what a context launch answers', () => {
  it('holds the launch’s id, the address to open and the signed packet', () => {
    expect(ContextLaunchResponse.parse(LAUNCH)).toEqual(LAUNCH);
  });

  it('may hold no packet, for a launch that runs without context', () => {
    const unsigned = { ...LAUNCH, signedPacket: null };
    expect(ContextLaunchResponse.parse(unsigned)).toEqual(unsigned);
  });

  it.each([
    ['no launch id', { ...LAUNCH, launchId: undefined }],
    ['the attempt’s id in place of the launch’s', { attemptId: LAUNCH.launchId, ...UNNAMED }],
    ['an address that is not one', { ...LAUNCH, launchUrl: 'session/coach-profile-7' }],
    ['an empty packet', { ...LAUNCH, signedPacket: '' }],
    ['the packet left out', { ...LAUNCH, signedPacket: undefined }],
  ])('refuses %s', (_, launch) => {
    expect(ContextLaunchResponse.safeParse(launch).success).toBe(false);
  });

  it('never sends a field it does not name, such as the packet unsigned', () => {
    const parsed = ContextLaunchResponse.parse({ ...LAUNCH, packet: { learner: {} } });
    expect(parsed).toEqual(LAUNCH);
  });
});

describe('the refusal of an install that keeps learner data inside', () => {
  it('has its own code, so the course page can say the item is not available here', () => {
    expect(ErrorCode.parse('launch_unavailable')).toBe('launch_unavailable');
  });
});
