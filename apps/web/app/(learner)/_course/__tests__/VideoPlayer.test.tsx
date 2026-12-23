import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { AttemptProgress, LaunchResponse, MyCourse } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_ID,
  attemptProgress,
  COURSE_ID,
  LAUNCH_ID,
  launchAnswer,
  myCourse,
  playback,
  uploadedLaunch,
} from '../../../../test/learning';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import {
  launch,
  readCourse,
  renewPlayback,
  sendProgress,
  type ClientResult,
} from '../../_client/learner-api';
import { openTabChannel, type TabChannel, type TabMessage } from '../../_player/takeover';
import { CourseView } from '../CourseView';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  readCourse: vi.fn(),
  confirmFinished: vi.fn(),
  launch: vi.fn(),
  sendProgress: vi.fn(),
  renewPlayback: vi.fn(),
}));
vi.mock('../../_player/takeover', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_player/takeover')),
  openTabChannel: vi.fn(),
}));

const DONE = '2026-12-05T10:00:00.000Z';
const START = 'Start the video';
const COMPLETED = 'Course completed';
const NOT_SAVED = 'Not saved yet. Trying again.';
const PATHS = { signInPath: null, signOutPath: null };
type Answer = ClientResult<AttemptProgress>;
const ok = (over: Partial<AttemptProgress> = {}): Answer => ({
  ok: true,
  data: attemptProgress(over),
});
const refused = (code: string, status: number, requestId: string | null = null) => ({
  ok: false as const,
  failure: { code, status, requestId },
});
const launches = (result: ClientResult<LaunchResponse> = { ok: true, data: launchAnswer() }) =>
  vi.mocked(launch).mockResolvedValue(result);
const show = (course: MyCourse = myCourse()) =>
  renderInTheme(<CourseView course={course} paths={PATHS} />);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const video = () => {
  const found = document.querySelector('video');
  if (found === null) {
    throw new Error('no video');
  }
  return found;
};
const readCourseAnswers = (course: MyCourse) =>
  vi.mocked(readCourse).mockResolvedValue({ ok: true, data: course });
const bar = () => screen.getByRole('progressbar', { name: 'Your progress' });

/** Presses the cover's button and waits for the browser's player to be on the page. */
async function begin(name = START) {
  fireEvent.click(screen.getByRole('button', { name }));
  await pass(0);
}

const loaded = new WeakSet<HTMLVideoElement>();

/** The browser's player says it is playing and moves on for this long. */
async function play(seconds: number) {
  const player = video();
  if (!loaded.has(player)) {
    loaded.add(player);
    fireEvent(player, new Event('loadedmetadata'));
  }
  Object.defineProperty(player, 'paused', { value: false, configurable: true });
  await act(async () => {
    fireEvent(player, new Event('playing'));
  });
  for (let step = 0; step < seconds; step += 1) {
    player.currentTime += 1;
    await pass(1000);
    fireEvent(player, new Event('timeupdate'));
  }
}

let turned: EventTarget;
const reveal = vi.fn();
const turnPhone = () => act(() => void turned.dispatchEvent(new Event('change')));

beforeEach(() => {
  vi.useFakeTimers();
  turned = new EventTarget();
  vi.stubGlobal('matchMedia', () => turned);
  Element.prototype.scrollIntoView = reveal.mockReset();
  resetNavigation(`/courses/${COURSE_ID}`);
  vi.mocked(openTabChannel).mockReset().mockReturnValue(null);
  vi.mocked(readCourse).mockReset().mockResolvedValue({ ok: true, data: myCourse() });
  vi.mocked(sendProgress).mockReset().mockResolvedValue(ok());
  vi.mocked(launch).mockReset();
  launches();
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a video course that plays an uploaded file', () => {
  const SECOND = playback({ url: '/media/videos/second-address' });
  const src = () => video().getAttribute('src');
  const fails = async () => {
    fireEvent(video(), new Event('error'));
    await pass(0);
  };
  const conflict = refused('conflict', 409);
  beforeEach(() => {
    launches({ ok: true, data: uploadedLaunch() });
    vi.mocked(renewPlayback).mockReset().mockResolvedValue({ ok: true, data: SECOND });
  });

  it('plays it from this site and reports the time played', async () => {
    show();
    await begin();
    expect(src()).toBe('/learner-api/media/videos/first-address');
    await play(31);
    expect(sendProgress).toHaveBeenCalled();
    expect(renewPlayback).not.toHaveBeenCalled();
  });

  it('moves to a new address when the video breaks, and tells the learner nothing', async () => {
    show();
    await begin();
    await fails();
    expect(renewPlayback).toHaveBeenCalledWith(ATTEMPT_ID, LAUNCH_ID);
    expect(src()).toBe('/learner-api/media/videos/second-address');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('offers another try, never another tab, when the new address does not play either', async () => {
    show();
    await begin();
    await fails();
    await fails();
    expect(screen.getByText('This video did not play')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /new tab/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(0);
    expect(renewPlayback).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('This video did not play')).toBeNull();
    expect(document.activeElement).toBe(video());
  });

  it('says that it is still loading, without a link to another tab', async () => {
    show();
    await begin();
    await pass(15_000);
    expect(screen.getByText('Still loading. Your connection may be slow.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /new tab/ })).toBeNull();
  });

  it.each([
    ['not_enrolled', 403, 'You are no longer enrolled in this course'],
    ['course_not_published', 409, 'This course is not available right now'],
  ])(
    'ends with the reason when the learner may no longer watch: %s',
    async (code, status, said) => {
      vi.mocked(renewPlayback).mockResolvedValue(refused(code, status));
      show();
      await begin();
      await fails();
      expect(screen.getByRole('heading', { name: said })).toBeTruthy();
      expect(document.querySelector('video')).toBeNull();
    },
  );

  it('goes back to its cover when the course was opened somewhere else', async () => {
    vi.mocked(renewPlayback).mockResolvedValue(refused('launch_superseded', 409));
    show();
    await begin();
    await fails();
    expect(screen.getByText(/opened again somewhere else/)).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();
  });

  it('launches afresh when the course plays a video from another site by now', async () => {
    vi.mocked(renewPlayback).mockResolvedValue(conflict);
    show();
    await begin();
    launches();
    await fails();
    expect(launch).toHaveBeenCalledTimes(2);
    expect(src()).toBe('https://media.example.org/fire.mp4');
  });

  it('takes a report and the video saying so at once as one change', async () => {
    vi.mocked(renewPlayback).mockResolvedValue(conflict);
    vi.mocked(sendProgress).mockResolvedValue(conflict);
    show();
    await begin();
    await play(5);
    launches();
    await fails();
    expect(launch).toHaveBeenCalledTimes(2);
    expect(src()).toBe('https://media.example.org/fire.mp4');
  });

  it('asks to sign in again, and then carries on', async () => {
    vi.mocked(renewPlayback).mockResolvedValueOnce(refused('unauthenticated', 401));
    show();
    await begin();
    await fails();
    expect(screen.getByRole('heading', { name: 'You are signed out' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(0);
    expect(screen.queryByRole('heading', { name: 'You are signed out' })).toBeNull();
    expect(src()).toBe('/learner-api/media/videos/second-address');
  });
});

describe('a video course before it starts', () => {
  it('launches nothing and loads no video while it is drawn', () => {
    show();
    expect(launch).not.toHaveBeenCalled();
    expect(document.querySelector('video')).toBeNull();
  });

  it('says how the course is completed and that only real play time counts', () => {
    show();
    expect(screen.getByText('It is completed once you have watched 90% of it.')).toBeTruthy();
    expect(screen.getByText(/Only time the video really plays counts/)).toBeTruthy();
  });

  it.each<[string, Partial<MyCourse>, string]>([
    ['nobody has started', {}, START],
    [
      'is in progress',
      { state: 'in_progress', attempt: attemptProgress({ progress: 0.4 }) },
      'Continue the video',
    ],
    ['is completed', { state: 'completed', completedAt: DONE }, 'Watch again'],
  ])('offers the right start for a course that %s', (_name, over, name) => {
    show(myCourse(over));
    expect(screen.getByRole('button', { name })).toBeTruthy();
  });

  it('shows how far the server says the learner is', () => {
    show(myCourse({ state: 'in_progress', attempt: attemptProgress({ progress: 0.4 }) }));
    expect(bar().getAttribute('aria-valuenow')).toBe('40');
  });
});

describe('starting a video', () => {
  it('launches the course on the press, once however often it is pressed', async () => {
    show();
    const button = screen.getByRole('button', { name: START });
    fireEvent.click(button);
    fireEvent.click(button);
    await pass(0);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(launch).toHaveBeenCalledWith(COURSE_ID);
  });

  // Both presses land before React draws the button as busy, so only the page's own lock stops them.
  it('launches once when two presses arrive before the button is redrawn', async () => {
    show();
    const button = screen.getByRole('button', { name: START });
    act(() => {
      button.click();
      button.click();
    });
    await pass(0);
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it('plays the launched address in the browser’s own player, with its controls', async () => {
    show();
    await begin();
    expect(video().getAttribute('src')).toBe('https://media.example.org/fire.mp4');
    expect(video().controls).toBe(true);
    expect(video().hasAttribute('playsinline')).toBe(true);
    expect(video().getAttribute('preload')).toBe('metadata');
  });

  it('moves focus to the player, which is named after the course', async () => {
    show();
    await begin();
    expect(document.activeElement).toBe(video());
    expect(video().getAttribute('aria-label')).toBe('Fire safety at work');
  });

  it.each([
    ['the server fails', refused('internal', 500)],
    ['the connection drops', refused('offline', 0)],
  ])('says the video could not start when %s, and can be pressed again', async (_name, failure) => {
    launches(failure);
    show();
    await begin();
    expect(screen.getByText('The video could not start. Try again.')).toBeTruthy();
    launches();
    await begin();
    expect(video()).toBeTruthy();
  });

  it.each([
    [
      'the learner is not enrolled',
      'not_enrolled',
      403,
      'You are no longer enrolled in this course',
    ],
    [
      'the course was taken offline',
      'course_not_published',
      409,
      'This course is not available right now',
    ],
    ['the sign-in ended', 'unauthenticated', 401, 'You are signed out'],
    ['there is no such course', 'not_found', 404, 'This course does not exist'],
  ])('shows a clear message when %s', async (_name, code, status, title) => {
    launches(refused(code, status));
    show();
    await begin();
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();
  });

  it('asks the server for the page again when the course turned out not to be a video', async () => {
    const link = {
      kind: 'link' as const,
      url: 'https://x.example.org/',
      completionRule: 'on_open' as const,
    };
    launches({ ok: true, data: launchAnswer({ content: link }) });
    show();
    await begin();
    expect(navigation.refresh).toHaveBeenCalled();
    expect(document.querySelector('video')).toBeNull();
  });
});

describe('progress while a video plays', () => {
  it('shows the progress of the launch, then of each answer, never its own count', async () => {
    launches({ ok: true, data: launchAnswer({ attempt: attemptProgress({ progress: 0.2 }) }) });
    vi.mocked(sendProgress).mockResolvedValue(ok({ progress: 0.25, timeSpentSeconds: 30 }));
    show();
    await begin();
    expect(bar().getAttribute('aria-valuenow')).toBe('20');
    await play(30);
    expect(sendProgress).toHaveBeenCalledWith(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 30,
      watchedSeconds: 30,
    });
    expect(bar().getAttribute('aria-valuenow')).toBe('25');
  });

  it('keeps the progress bar out of the live regions, so it is not read out on every beat', async () => {
    show();
    await begin();
    expect(bar().closest('[role="status"], [aria-live]')).toBeNull();
  });

  it('announces the completion the server recorded and leaves the video and focus alone', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ progress: 1, completedAt: DONE }));
    show();
    await begin();
    await play(30);
    expect(screen.getByText(COMPLETED).closest('[role="status"]')).not.toBeNull();
    expect(document.activeElement).toBe(video());
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled();
  });

  it('is not complete at full progress until the server says so', async () => {
    vi.mocked(sendProgress).mockResolvedValue(ok({ progress: 1 }));
    show();
    await begin();
    await play(30);
    expect(screen.queryByText(COMPLETED)).toBeNull();
  });

  it('says quietly when a report did not save, and stops saying so once it has', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('offline', 0));
    show();
    await begin();
    await play(30);
    expect(screen.getByText(NOT_SAVED).closest('[aria-live="polite"]')).not.toBeNull();
    await play(3);
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  });

  it('says so when the video ended before enough of it was watched', async () => {
    show();
    await begin();
    await play(10);
    Object.defineProperty(video(), 'ended', { value: true, configurable: true });
    await act(async () => {
      fireEvent(video(), new Event('ended'));
    });
    expect(screen.getByText(/has ended, but not enough of it has played/)).toBeTruthy();
  });

  it('explains that faster than normal speed counts as real time', async () => {
    show();
    await begin();
    video().playbackRate = 2;
    await act(async () => {
      fireEvent(video(), new Event('ratechange'));
    });
    expect(screen.getByText(/Faster than normal speed/)).toBeTruthy();
  });
});

describe('a video that will not play', () => {
  it('says so and offers the video in a new tab, where time is not counted', async () => {
    show();
    await begin();
    await act(async () => {
      fireEvent(video(), new Event('error'));
    });
    expect(screen.getByRole('heading', { name: 'This video cannot be played here' })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Open the video in a new tab' });
    expect(link.getAttribute('href')).toBe('https://media.example.org/fire.mp4');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText(/time watched there is not counted/)).toBeTruthy();
  });

  it('offers to try again when a video that was playing stops loading', async () => {
    show();
    await begin();
    Object.defineProperty(video(), 'readyState', { value: 1, configurable: true });
    await act(async () => {
      fireEvent(video(), new Event('loadedmetadata'));
    });
    await play(5);
    await act(async () => {
      fireEvent(video(), new Event('error'));
    });
    const retry = screen.getByRole('button', { name: 'Try again' });
    retry.focus();
    fireEvent.click(retry);
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(video());
  });

  it('says it is still loading after 15 seconds with nothing to show', async () => {
    show();
    await begin();
    await pass(15_000);
    expect(screen.getByText(/Still loading/)).toBeTruthy();
  });
});

describe('a refusal in the middle of a video', () => {
  it('pauses and says the sign-in ended, then sends the same figures again when asked', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('unauthenticated', 401));
    show();
    await begin();
    await play(30);
    expect(screen.getByRole('heading', { name: 'You are signed out' })).toBeTruthy();
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(video()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(0);
    expect(sendProgress).toHaveBeenCalledTimes(2);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'You are signed out' })).toBeNull();
    expect(document.activeElement).toBe(video());
  });

  it('says it did not work only once the server has said no again', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('unauthenticated', 401));
    show();
    await begin();
    await play(30);
    let answer = (_: Answer) => {};
    vi.mocked(sendProgress).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(0);
    expect(screen.getByText('Checking again.')).toBeTruthy();
    expect(screen.queryByText(/did not work/)).toBeNull();
    answer(refused('unauthenticated', 401));
    await pass(0);
    expect(screen.getByText(/did not work/)).toBeTruthy();
  });

  it.each([
    [
      'the enrolment was removed',
      'not_enrolled',
      403,
      'You are no longer enrolled in this course',
      /progress so far is saved/,
    ],
    [
      'the course was taken offline',
      'course_not_published',
      409,
      'This course is not available right now',
      /progress so far is saved/,
    ],
    ['the attempt is gone', 'not_found', 404, 'This course does not exist', /My courses lists/],
    [
      'the report was refused',
      'validation_failed',
      400,
      'Something went wrong',
      /give this reference to support/,
    ],
  ])(
    'takes the player away with a clear message when %s',
    async (_name, code, status, title, body) => {
      vi.mocked(sendProgress).mockResolvedValueOnce(refused(code, status, 'req-8'));
      show();
      await begin();
      await play(30);
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
      expect(screen.getByText(body)).toBeTruthy();
      expect(document.querySelector('video')).toBeNull();
      expect(screen.getByRole('link', { name: /Back to My courses|My courses/ })).toBeTruthy();
    },
  );

  it('asks the server for the whole page again when the account was turned off', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('deactivated', 403));
    show();
    await begin();
    await play(30);
    expect(navigation.refresh).toHaveBeenCalled();
  });

  it('launches once more when the course changed under the player', async () => {
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('conflict', 409));
    show();
    await begin();
    await play(30);
    await pass(0);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(video()).toBeTruthy();
  });
});

describe('the course opened again somewhere else', () => {
  const ELSEWHERE =
    'This course was opened again somewhere else, so time here is no longer counted.';
  const superseded = () =>
    vi.mocked(sendProgress).mockResolvedValueOnce(refused('launch_superseded', 409));

  it('stops the player and counts nothing more, without trying again', async () => {
    superseded();
    show();
    await begin();
    await play(30);
    await pass(120_000);
    expect(sendProgress).toHaveBeenCalledTimes(1);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(document.querySelector('video')).toBeNull();
  });

  it('says so plainly and moves focus to it, keeping the progress the server holds', async () => {
    superseded();
    readCourseAnswers(
      myCourse({ state: 'in_progress', attempt: attemptProgress({ progress: 0.3 }) }),
    );
    show();
    await begin();
    await play(30);
    await pass(0);
    const note = screen.getByText(ELSEWHERE);
    expect(note.closest('[tabindex="-1"]')).toBe(document.activeElement);
    expect(bar().getAttribute('aria-valuenow')).toBe('30');
  });

  it('opens it again here when the learner asks, with a launch of its own', async () => {
    superseded();
    show();
    await begin();
    await play(30);
    await pass(0);
    fireEvent.click(screen.getByRole('button', { name: 'Continue here' }));
    await pass(0);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(video()).toBeTruthy();
    expect(screen.queryByText(ELSEWHERE)).toBeNull();
  });
});

describe('two tabs and leaving', () => {
  /** A channel the test speaks on as the other tab. */
  function otherTab() {
    const handlers = new Set<(message: TabMessage) => void>();
    const posted: string[] = [];
    const channel: TabChannel & { close(): void } = {
      tab: 'this',
      post: (type) => void posted.push(type),
      listen(handler) {
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
      close: () => undefined,
    };
    vi.mocked(openTabChannel).mockReturnValue(channel);
    const says = (type: TabMessage['type']) =>
      act(async () => handlers.forEach((handler) => handler({ type, from: 'other' })));
    return { posted, says };
  }

  it('tells other tabs before launching, and waits a moment for one to answer', async () => {
    const other = otherTab();
    show();
    fireEvent.click(screen.getByRole('button', { name: START }));
    await pass(0);
    expect(other.posted).toEqual(['taking']);
    expect(launch).not.toHaveBeenCalled();
    await pass(250);
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it('pauses, saves and goes back to the start when another tab takes the course over', async () => {
    const other = otherTab();
    show();
    fireEvent.click(screen.getByRole('button', { name: START }));
    await pass(250);
    await play(10);
    await other.says('taking');
    await pass(0);
    expect(other.posted).toEqual(['taking', 'busy', 'released']);
    expect(sendProgress).toHaveBeenLastCalledWith(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 10,
      watchedSeconds: 10,
    });
    expect(document.querySelector('video')).toBeNull();
    expect(screen.getByText('This course carried on in another tab.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue the video' })).toBeTruthy();
  });

  it('saves the last stretch on leaving the page, then asks for fresh pages', async () => {
    const view = show();
    await begin();
    await play(10);
    view.unmount();
    expect(sendProgress).toHaveBeenLastCalledWith(ATTEMPT_ID, {
      launchId: LAUNCH_ID,
      positionSeconds: 10,
      watchedSeconds: 10,
    });
    await pass(0);
    expect(navigation.refresh).toHaveBeenCalled();
  });
});

describe('turning the phone', () => {
  it('brings a playing video back into view', async () => {
    show();
    await begin();
    await play(1);
    await turnPhone();
    expect(reveal).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
    expect(reveal.mock.contexts[0]).toBe(video());
  });

  it('leaves the page where it is while the video is paused', async () => {
    show();
    await begin();
    await turnPhone();
    expect(reveal).not.toHaveBeenCalled();
  });

  it('neither launches again nor replaces the player', async () => {
    show();
    await begin();
    await play(1);
    const player = video();
    await turnPhone();
    expect(video()).toBe(player);
    expect(player.currentTime).toBe(1);
    expect(launch).toHaveBeenCalledTimes(1);
  });
});

describe('how much is left, once the course is completed', () => {
  // The server forgives the last second, so a completed course can hold a little under its target.
  const DONE_SHORT = attemptProgress({ progress: 0.89, completedAt: DONE });

  it('is nothing, while the video plays on', async () => {
    vi.mocked(sendProgress).mockResolvedValue({ ok: true, data: DONE_SHORT });
    show();
    await begin();
    expect(screen.getByText('Completes at 90%')).toBeTruthy();
    await play(30);
    expect(screen.getByText(COMPLETED)).toBeTruthy();
    expect(screen.queryByText(/Completes at/)).toBeNull();
    expect(bar().getAttribute('aria-valuenow')).toBe('100');
  });

  it('is nothing on the cover either', () => {
    show(myCourse({ state: 'completed', completedAt: DONE, attempt: DONE_SHORT }));
    expect(bar().getAttribute('aria-valuenow')).toBe('100');
    expect(screen.queryByText(/Completes at/)).toBeNull();
  });
});
