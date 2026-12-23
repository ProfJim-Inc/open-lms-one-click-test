import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptProgress, CONTENT_ORIGIN, COURSE_ID, scormAnswer } from '../../../../test/learning';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { changed, done, itemAnswer, ITEMS, only, outline } from '../../../../test/outline';
import { renderInTheme } from '../../../../test/render';
import type { MyOutline } from '../../../_api/my-outline';
import { confirmFinished, launch, launchItem, readOutline } from '../../_client/learner-api';
import { ItemView } from '../ItemView';

vi.mock('next/navigation', async () => {
  const { navigation: one, navigationMock } = await import('../../../../test/next-navigation');
  // The real router is one object for as long as the page is.
  return { ...navigationMock, useRouter: () => one };
});
vi.mock('../../_client/learner-api', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../_client/learner-api')),
  readOutline: vi.fn(),
  confirmFinished: vi.fn(),
  launch: vi.fn(),
  launchItem: vi.fn(),
  sendProgress: vi.fn(),
}));

const DONE = '2026-12-06T10:00:00.000Z';
const PATHS = { signInPath: null, signOutPath: null };
const COURSE = `/courses/${COURSE_ID}`;
const ITEM = `${COURSE}/items`;
const refused = (code: string, status: number) => ({
  ok: false as const,
  failure: { code, status, requestId: null },
});

const view = (itemId: string, source: MyOutline) => (
  <ItemView outline={source} itemId={itemId} paths={PATHS} />
);
const show = (itemId: string, source = outline()) => renderInTheme(view(itemId, source));
const list = () => within(screen.getByRole('navigation', { name: 'In this course' }));
const link = (name: string | RegExp) => screen.getByRole('link', { name });
const goesTo = (name: string) => link(name).getAttribute('href');
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const press = (name: string | RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const started = (itemId: string) =>
  changed(outline(), (item) =>
    item.id === itemId ? { ...item, state: 'in_progress', attempt: attemptProgress() } : item,
  );
const finished = () => ({
  ...changed(outline(), done),
  state: 'completed' as const,
  completedAt: DONE,
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => new EventTarget());
  vi.stubGlobal('BroadcastChannel', undefined);
  Element.prototype.scrollIntoView = vi.fn();
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
  resetNavigation(`${ITEM}/${ITEMS.pricing}`);
  [launch, launchItem, confirmFinished].forEach((call) => vi.mocked(call).mockReset());
  vi.mocked(readOutline).mockReset().mockResolvedValue({ ok: true, data: outline() });
});
afterEach(() => {
  // Leaving a package reads the pages anew a second later, in the middle of another test.
  vi.useFakeTimers();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the list of a course', () => {
  it('names each item with its kind and state, and marks the open one', () => {
    show(ITEMS.objections);
    expect(list().getByText('1 of 4 done')).toBeTruthy();
    expect(list().getByRole('link', { name: 'Welcome Web page · Done' })).toBeTruthy();
    const open = document.querySelectorAll('[aria-current="true"]');
    expect(open).toHaveLength(1);
    expect(open[0]?.textContent).toContain('Price objections Video · 12 minNow');
  });

  it('shows the module of the open item, and opens another on a press', () => {
    show(ITEMS.objections);
    expect(list().queryByRole('link', { name: /Pricing game/ })).toBeNull();
    fireEvent.click(list().getByRole('button', { name: 'Practice 0 of 2 done' }));
    expect(goesTo('Pricing game Interactive lesson')).toBe(`${ITEM}/${ITEMS.game}`);
  });

  it('is not there for a course of one item, which reads as a course', () => {
    show(ITEMS.pricing, only(ITEMS.pricing));
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(heading()).toBe('Sales onboarding');
    expect(goesTo('My courses')).toBe('/courses');
    expect(screen.getByText('This course is a page on another site')).toBeTruthy();
  });
});

describe('one item', () => {
  it('is headed by its own name and place, and leads back to its course', () => {
    show(ITEMS.objections);
    expect(heading()).toBe('Price objections');
    expect(screen.getByText('The basics, 2 of 2 · Video · 12 min')).toBeTruthy();
    expect(goesTo('Sales onboarding')).toBe(COURSE);
  });

  it('has previous and next over the whole course, and starts nothing by itself', () => {
    show(ITEMS.objections);
    expect(goesTo('Previous item: Welcome')).toBe(`${ITEM}/${ITEMS.welcome}`);
    expect(goesTo('Next item: Our pricing page')).toBe(`${ITEM}/${ITEMS.pricing}`);
    expect(launchItem).not.toHaveBeenCalled();
  });

  it('has no previous at the start and no next at the end', () => {
    const { rerender } = show(ITEMS.welcome);
    expect(screen.queryByRole('link', { name: /^Previous/ })).toBeNull();
    rerender(view(ITEMS.game, outline()));
    expect(screen.queryByRole('link', { name: /^Next/ })).toBeNull();
  });

  it('opens a web page at the address of the item, not of the course', () => {
    show(ITEMS.pricing);
    const form = screen.getByRole('button', { name: /^Open the page/ }).closest('form');
    expect(form?.getAttribute('action')).toBe(
      `/learner-api/me/courses/${COURSE_ID}/items/${ITEMS.pricing}/open`,
    );
    expect(screen.getByText('This item is a page on another site')).toBeTruthy();
  });

  it('launches a video as an item, in the same player', async () => {
    vi.mocked(launchItem).mockResolvedValue({ ok: true, data: itemAnswer() });
    show(ITEMS.objections);
    await press('Start the video');
    expect(launchItem).toHaveBeenCalledWith(COURSE_ID, ITEMS.objections);
    expect(launch).not.toHaveBeenCalled();
    expect(document.querySelector('video')?.getAttribute('aria-label')).toBe('Price objections');
  });

  it('launches a package as an item, in the same frame', async () => {
    const item = { id: ITEMS.game, title: 'Pricing game' };
    vi.mocked(launchItem).mockResolvedValue({ ok: true, data: { ...scormAnswer(), item } });
    show(ITEMS.game);
    await press('Start the item');
    expect(document.querySelector('iframe')?.src).toBe(`${CONTENT_ORIGIN}/s/launch/`);
    expect(screen.getByRole('button', { name: 'Close the item' })).toBeTruthy();
  });
});

describe('finishing an item', () => {
  const finish = async (source: MyOutline) => {
    vi.mocked(confirmFinished).mockResolvedValue({
      ok: true,
      data: attemptProgress({ progress: 1, completedAt: DONE }),
    });
    show(ITEMS.pricing, source);
    await press('I have finished');
  };

  it('says so, counts it in the list, and offers the next item without going there', async () => {
    await finish(started(ITEMS.pricing));
    expect(screen.getByText('Item completed').closest('[role="status"]')).toBeTruthy();
    expect(list().getByText('2 of 4 done')).toBeTruthy();
    expect(link('Next item: Pricing game').getAttribute('data-main')).toBe('true');
    expect(heading()).toBe('Our pricing page');
  });

  it('reads the course anew: only the server says when all of it is completed', async () => {
    await finish(started(ITEMS.pricing));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Course completed')).toBeNull();
  });

  it('points to what is left once the last item is done', async () => {
    await finish(changed(started(ITEMS.pricing), (item) => (item.id === ITEMS.game ? null : item)));
    expect(goesTo('See the item still to do')).toBe(COURSE);
  });

  it('names no number once all is done here and the server has not said so yet', async () => {
    const lastOne = changed(started(ITEMS.pricing), (item) =>
      item.id === ITEMS.pricing ? item : done(item),
    );
    const { modules } = lastOne;
    await finish({
      ...lastOne,
      modules: [modules[0]!, { ...modules[1]!, items: [...modules[1]!.items].reverse() }],
    });
    expect(list().getByText('4 of 4 done')).toBeTruthy();
    expect(screen.queryByText(/still to do/)).toBeNull();
    expect(goesTo('Back to the course')).toBe(COURSE);
  });

  it('says the course is completed when the server does', () => {
    show(ITEMS.pricing, finished());
    expect(screen.getByText('Course completed')).toBeTruthy();
    expect(goesTo('Back to My courses')).toBe('/courses');
  });

  it('names the day the course was completed, not the day of the item on screen', () => {
    show(ITEMS.welcome, finished());
    const banner = screen.getByText('Course completed').closest('[role="status"]');
    expect(banner?.querySelector('time')?.dateTime).toBe(DONE);
  });

  it('names the day of the item while the course is not completed', () => {
    show(ITEMS.welcome, outline());
    const banner = screen.getByText('Item completed').closest('[role="status"]');
    expect(banner?.querySelector('time')?.dateTime).toBe('2026-12-05T10:00:00.000Z');
  });
});

describe('a course that changed', () => {
  it('stays completed for someone who had finished it before an item was added', () => {
    const grown = changed(finished(), (item) =>
      item.id === ITEMS.game ? { ...item, state: 'not_started', attempt: null } : item,
    );
    show(ITEMS.game, grown);
    expect(screen.getByText(/was added later, and your course stays completed/)).toBeTruthy();
    expect(screen.queryByText('Course completed')).toBeNull();
  });

  it('says an item is gone, and leads back to the course', async () => {
    vi.mocked(launchItem).mockResolvedValue(refused('not_found', 404));
    show(ITEMS.objections);
    await press('Start the video');
    expect(screen.getByText('This item is not in the course')).toBeTruthy();
    expect(goesTo('Back to Sales onboarding')).toBe(COURSE);
  });

  it('says so too when the item left the course while its page was open', () => {
    const { rerender } = show(ITEMS.game);
    rerender(view(ITEMS.game, only(ITEMS.welcome)));
    expect(screen.getByText('This item is not in the course')).toBeTruthy();
  });

  it('keeps the messages about the course itself', async () => {
    vi.mocked(launchItem).mockResolvedValue(refused('not_enrolled', 403));
    show(ITEMS.objections);
    await press('Start the video');
    expect(screen.getByText('You are no longer enrolled in this course')).toBeTruthy();
    expect(goesTo('Back to My courses')).toBe('/courses');
  });

  it('keeps a video playing when the other items leave the course', async () => {
    vi.mocked(launchItem).mockResolvedValue({ ok: true, data: itemAnswer() });
    const { rerender } = show(ITEMS.objections);
    await press('Start the video');
    const video = document.querySelector('video');
    rerender(view(ITEMS.objections, only(ITEMS.objections)));
    expect(video).not.toBeNull();
    expect(document.querySelector('video')).toBe(video);
  });

  it('opens nothing once the course was taken offline', () => {
    show(ITEMS.objections, { ...finished(), available: false });
    expect(screen.getByText('This course is no longer available.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /the video|again/ })).toBeNull();
  });
});
