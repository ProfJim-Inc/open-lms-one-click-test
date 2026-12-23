import { afterEach, describe, expect, it, vi } from 'vitest';
import { coachFromSettings } from '../coach';

const URL_OF_COACH = 'https://coach.example.org/i/1';
const PICTURE = 'https://images.example.org/ada.png';

function settings(url: string, name = '', image = ''): void {
  vi.stubEnv('LMS_COACH_URL', url);
  vi.stubEnv('LMS_COACH_NAME', name);
  vi.stubEnv('LMS_COACH_IMAGE', image);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the coach from the settings', () => {
  it('has the address, name and picture that were set', () => {
    settings(` ${URL_OF_COACH} `, ' Ada ', PICTURE);
    expect(coachFromSettings()).toEqual({ name: 'Ada', image: PICTURE, href: URL_OF_COACH });
  });

  it('needs only an address', () => {
    settings(URL_OF_COACH);
    expect(coachFromSettings()).toEqual({ name: 'Coach', image: null, href: URL_OF_COACH });
  });

  it('leaves out a picture that is not a safe address', () => {
    settings(URL_OF_COACH, 'Ada', 'javascript:alert(1)');
    expect(coachFromSettings().image).toBeNull();
  });

  it.each(['', 'coach', '/coach', 'http://coach.example.org', 'javascript:alert(1)'])(
    'is still there, not connected yet, when the address is "%s"',
    (address) => {
      settings(address, 'Ada', PICTURE);
      expect(coachFromSettings()).toEqual({ name: 'Ada', image: PICTURE, href: null });
    },
  );
});
