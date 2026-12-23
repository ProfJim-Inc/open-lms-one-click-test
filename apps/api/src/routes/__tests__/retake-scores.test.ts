import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseProgress, type ReportedScore } from '@open-lms/contracts';
import { type Actor } from '../../__tests__/world.js';
import {
  commit,
  openPlayerWorld,
  packageZip,
  play,
  playable,
  type PlayerWorld,
  sessionOf,
} from '../../scorm/__tests__/player-world.js';
import { manifest12, manifest2004 } from '../../scorm/package/__tests__/packages.js';

let w: PlayerWorld;
let manager: Actor;

beforeAll(async () => {
  w = await openPlayerWorld();
  manager = await w.actor(['manager']);
});

afterAll(() => w.close());

type Values = Record<string, string>;
type Verdict = 'passed' | 'failed';

/** How content of one version says things. */
interface Words {
  manifest: string;
  score: (points: number) => Values;
  completed: Values;
  incomplete: Values;
  verdict: (verdict: Verdict) => Values;
}

const V12: Words = {
  manifest: manifest12().replace(/<adlcp:masteryscore>.*<\/adlcp:masteryscore>/, ''),
  score: (points) => ({ 'cmi.core.score.raw': `${points}` }),
  completed: { 'cmi.core.lesson_status': 'completed' },
  incomplete: { 'cmi.core.lesson_status': 'incomplete' },
  verdict: (verdict) => ({ 'cmi.core.lesson_status': verdict }),
};

const V2004: Words = {
  manifest: manifest2004().replace(/<adlcp:completionThreshold[^>]*>/, ''),
  score: (points) => ({ 'cmi.score.raw': `${points}`, 'cmi.score.scaled': `${points / 100}` }),
  completed: { 'cmi.completion_status': 'completed' },
  incomplete: { 'cmi.completion_status': 'incomplete' },
  verdict: (verdict) => ({
    'cmi.completion_status': 'completed',
    'cmi.success_status': verdict,
  }),
};

const MEASURED: Words = {
  ...V2004,
  manifest: manifest2004(),
  completed: { 'cmi.progress_measure': '1' },
  incomplete: { 'cmi.progress_measure': '0.2' },
  verdict: (verdict) => ({ 'cmi.progress_measure': '1', 'cmi.success_status': verdict }),
};

const SUSPEND = { 'cmi.exit': 'suspend' };
const NONE = { item: null, scaled: null, raw: null, verdict: null };
const scored = (points: number, verdict: Verdict | null, final = true): ReportedScore[] => [
  { ...NONE, scaled: points / 100, raw: points, verdict, final },
];

/** Someone in a course of its own, who can open it as often as they like. */
async function learnerIn(manifest: string) {
  const at = await playable(w, packageZip([], manifest));
  const open = async () => {
    const played = await play(at);
    await sessionOf(w, played);
    let sent = 0;
    return async (values: Values, end?: 'finish') => {
      expect((await commit(w, played, sent, values, end)).status).toBe(200);
      sent += Object.keys(values).length;
    };
  };
  const now = async () => {
    const { body } = await manager.call('get', `/progress/courses/${at.courseId}/learners`);
    return CourseProgress.parse(body).items[0].scores;
  };
  return { open, now };
}

describe.each([
  ['SCORM 1.2 that leaves its old status', V12, {}, {}, null],
  ['SCORM 1.2 that starts as incomplete', V12, V12.incomplete, {}, null],
  ['SCORM 1.2 with a mastery score', { ...V12, manifest: manifest12() }, {}, {}, 'failed'],
  [
    'SCORM 1.2 with a mastery score that starts as incomplete',
    { ...V12, manifest: manifest12() },
    V12.incomplete,
    {},
    'failed',
  ],
  ['SCORM 2004 that goes on with its data', V2004, {}, SUSPEND, null],
  ['SCORM 2004 that starts as incomplete', V2004, V2004.incomplete, SUSPEND, null],
  ['SCORM 2004 with new data', V2004, {}, {}, null],
  ['SCORM 2004 with a completion threshold', MEASURED, {}, SUSPEND, null],
  ['SCORM 2004 at a new start of its measure', MEASURED, MEASURED.incomplete, SUSPEND, null],
] as const)('a second round of %s', (_name, words, starts, exit, judged) => {
  /** Someone who passed with 90% and has opened the course again. */
  async function again() {
    const { open, now } = await learnerIn(words.manifest);
    const first = await open();
    await first({ ...words.score(90), ...words.verdict('passed'), ...exit }, 'finish');
    expect(await now()).toEqual(scored(90, 'passed'));
    const say = await open();
    await say(starts);
    return { open, now, say };
  }

  it('leaves the finished result alone when it stops half way', async () => {
    const { open, now, say } = await again();
    await say(words.score(25));
    expect(await now()).toEqual(scored(90, 'passed'));
    await say(exit, 'finish');
    expect(await now()).toEqual(scored(90, 'passed'));
    const third = await open();
    await third(words.score(30), 'finish');
    expect(await now()).toEqual(scored(90, 'passed'));
  });

  it('replaces it when it ends with a verdict', async () => {
    const { now, say } = await again();
    await say(words.score(25));
    await say({ ...words.score(60), ...words.verdict('failed'), ...exit }, 'finish');
    expect(await now()).toEqual(scored(60, 'failed'));
  });

  it('counts a score that comes after its verdict', async () => {
    const { now, say } = await again();
    await say(words.verdict('failed'));
    await say(words.score(60));
    await say(exit, 'finish');
    expect(await now()).toEqual(scored(60, 'failed'));
  });

  it('does not lend the old verdict to a new score', async () => {
    const { now, say } = await again();
    await say(words.score(60));
    await say({ ...words.completed, ...exit }, 'finish');
    expect(await now()).toEqual(scored(60, judged));
  });

  it('changes nothing when it only says that it is completed, as when someone looks back', async () => {
    const { now, say } = await again();
    await say({ ...words.completed, ...exit }, 'finish');
    expect(await now()).toEqual(scored(90, 'passed'));
  });
});

describe.each([
  ['SCORM 1.2', V12],
  ['SCORM 2004', V2004],
])('a first round of %s', (_name, words) => {
  it('counts its newest score, which is not final', async () => {
    const { open, now } = await learnerIn(words.manifest);
    const say = await open();
    await say({ ...words.incomplete, ...words.score(40) });
    await say(words.score(25));
    expect(await now()).toEqual(scored(25, null, false));
  });
});
