import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { attemptProgress, LAUNCH_ID, launchedCourse, ltiAnswer } from '../../../../test/learning';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { launch, readCourse } from '../../_client/learner-api';
import { CourseView } from '../CourseView';

vi.mock('next/navigation', async () => {
  const { navigation: one, navigationMock } = await import('../../../../test/next-navigation');
  return { ...navigationMock, useRouter: () => one };
});
vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  readCourse: vi.fn(),
  launch: vi.fn(),
}));
vi.mock('../../_player/takeover', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_player/takeover')),
  openTabChannel: () => null,
}));

const DONE = '2026-12-05T10:00:00.000Z';
const PATHS = { signInPath: null, signOutPath: null };
const OPEN = 'Open the course (opens in a new tab)';

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const button = (name: string) => screen.getByRole('button', { name });
const form = () => document.querySelector('form');
const policy = () => document.head.querySelector<HTMLMetaElement>('meta[name=referrer]')?.content;

async function start(name = 'Start the course') {
  fireEvent.click(button(name));
  await pass();
}

async function openTool() {
  fireEvent.submit(form() as HTMLFormElement);
  await pass();
}

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = vi.fn();
  resetNavigation();
  vi.mocked(launch).mockReset().mockResolvedValue({ ok: true, data: ltiAnswer() });
  vi.mocked(readCourse).mockReset();
  renderInTheme(<CourseView course={launchedCourse('lti')} paths={PATHS} />);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('launches nothing until the learner starts it', () => {
  expect(launch).not.toHaveBeenCalled();
  expect(form()).toBeNull();
});

it('posts what starts the tool to a new tab, and keeps it out of the address', async () => {
  await start();
  expect(form()?.method).toBe('post');
  expect(form()?.action).toBe('https://api.example.org/lti/start');
  expect(form()?.target).toBe('_blank');
  // Not noreferrer: it would hide the origin that the start of a launch asks for.
  expect(form()?.getAttribute('rel')).toBe('noopener');
  expect(Object.fromEntries(new FormData(form() as HTMLFormElement))).toEqual({
    launch: LAUNCH_ID,
    key: 'start-key',
  });
  expect(button(OPEN)).toBeTruthy();
  expect(document.querySelector('iframe')).toBeNull();
});

it('names the site to the start of the launch, and no longer once the learner leaves', async () => {
  expect(policy()).toBeUndefined();
  await start();
  expect(policy()).toBe('strict-origin');
  await openTool();
  expect(policy()).toBe('strict-origin');
  cleanup();
  expect(policy()).toBeUndefined();
});

it('offers a new launch once the tool was opened, as a launch works once', async () => {
  await start();
  await openTool();
  expect(form()).toBeNull();
  expect(screen.getByText('The course is open in another tab')).toBeTruthy();
  await start('Open it again');
  expect(launch).toHaveBeenCalledTimes(2);
  expect(form()).not.toBeNull();
});

it('shows the completion when the learner comes back after the tool sent its result', async () => {
  const attempt = attemptProgress({ progress: 1, completedAt: DONE });
  const data = launchedCourse('lti', { state: 'completed', completedAt: DONE, attempt });
  vi.mocked(readCourse).mockResolvedValue({ ok: true, data });
  await start();
  await openTool();
  expect(screen.queryByText('Course completed')).toBeNull();
  window.dispatchEvent(new Event('focus'));
  await pass(1000);
  expect(screen.getByText('Course completed')).toBeTruthy();
});
