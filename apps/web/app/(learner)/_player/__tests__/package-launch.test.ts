import { describe, expect, it } from 'vitest';
import {
  cmi5Answer,
  CONTENT_ORIGIN,
  launchAnswer,
  LAUNCH_ID,
  ltiAnswer,
  scormAnswer,
} from '../../../../test/learning';
import { openingOf } from '../package-launch';

const ALMOST_TWELVE_HOURS = (12 * 60 - 1) * 60_000;

describe('what a launched package opens', () => {
  it('puts SCORM in a frame, which says how it is doing', () => {
    expect(openingOf(scormAnswer())).toEqual({
      url: `${CONTENT_ORIGIN}/s/launch/`,
      form: null,
      reports: true,
      ownWindow: false,
      lastsMs: ALMOST_TWELVE_HOURS,
    });
  });

  it('puts cmi5 content of the package in a frame, which says nothing', () => {
    expect(openingOf(cmi5Answer())).toMatchObject({
      reports: false,
      ownWindow: false,
      lastsMs: ALMOST_TWELVE_HOURS,
    });
  });

  it.each([
    ['that asks for a window of its own', cmi5Answer('OwnWindow')],
    ['on a site of its own', cmi5Answer('AnyWindow', 'https://lessons.example.com')],
  ])('gives cmi5 content %s a tab', (_what, answer) => {
    expect(openingOf(answer)).toMatchObject({ ownWindow: true });
  });

  it('gives an outside tool a tab, and what starts it in a form', () => {
    expect(openingOf(ltiAnswer())).toMatchObject({
      url: 'https://api.example.org/lti/start',
      form: { launch: LAUNCH_ID, key: 'start-key' },
      reports: false,
      ownWindow: true,
    });
  });

  it('opens nothing for another kind of course', () => {
    expect(openingOf(launchAnswer())).toBeNull();
  });
});
