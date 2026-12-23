import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { requestStateFocus } from '../../../admin/_ui/state-focus';
import { LearnerErrorCard } from '../LearnerErrorCard';
import { LearnerMessage, LearnerStateScreen } from '../LearnerMessage';
import { LEARNER_COPY, type MessageKind } from '../state-copy';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);

const KINDS = Object.keys(LEARNER_COPY) as MessageKind[];
const NO_PATHS = { signInPath: null, signOutPath: null };
const PATHS = { signInPath: '/sign-in', signOutPath: '/sign-out' };
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const buttons = () => screen.queryAllByRole('button').map((button) => button.textContent);

beforeEach(() => resetNavigation('/courses/abc'));
afterEach(cleanup);

it('centers the message and its actions even when they wrap', () => {
  renderInTheme(<LearnerMessage kind="signed_out" {...PATHS} />);
  const card = screen.getByRole('heading').parentElement!;
  const actions = screen.getByRole('button', { name: 'Sign in' }).closest('form')!.parentElement!;
  expect(getComputedStyle(card).justifyItems).toBe('center');
  expect(getComputedStyle(card).textAlign).toBe('center');
  expect(getComputedStyle(actions).justifyContent).toBe('center');
});

describe('every learner state', () => {
  it.each(KINDS)('%s has one heading, a body and a named product, and no admin wording', (kind) => {
    renderInTheme(<LearnerMessage kind={kind} {...PATHS} />);
    expect(heading()).toBe(LEARNER_COPY[kind].title);
    expect(screen.getByText(LEARNER_COPY[kind].body)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/admin area|admin access/i);
  });

  it.each(KINDS)('%s uses plain punctuation: no long dashes', (kind) => {
    const { title, body } = LEARNER_COPY[kind];
    expect(`${title} ${body}`).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('the next steps a state offers', () => {
  it('offers no sign-in or sign-out button while those routes do not exist', () => {
    renderInTheme(<LearnerMessage kind="signed_out" {...NO_PATHS} />);
    expect(buttons()).toEqual([]);
  });

  it('offers sign-in, carrying the page to come back to, once the route exists', () => {
    renderInTheme(<LearnerMessage kind="signed_out" {...PATHS} />);
    expect(buttons()).toEqual(['Sign in']);
    const returnTo = document.querySelector<HTMLInputElement>('input[name="returnTo"]');
    expect(returnTo?.value).toBe('/courses/abc');
  });

  it('offers sign-out to a person who is not on the list', () => {
    renderInTheme(<LearnerMessage kind="not_registered" {...PATHS} />);
    expect(buttons()).toEqual(['Sign out']);
  });

  it('asks the server again on "Try again"', () => {
    renderInTheme(<LearnerMessage kind="unreachable" {...NO_PATHS} />);
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });

  it('runs the given retry instead when there is one', () => {
    const onRetry = vi.fn();
    renderInTheme(<LearnerMessage kind="signed_out_midway" onRetry={onRetry} {...NO_PATHS} />);
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(navigation.refresh).not.toHaveBeenCalled();
  });

  it.each<MessageKind>([
    'page_not_found',
    'course_not_found',
    'not_enrolled',
    'course_unavailable',
    'unenrolled_midway',
    'unpublished_midway',
  ])('%s links back to My courses', (kind) => {
    renderInTheme(<LearnerMessage kind={kind} {...NO_PATHS} />);
    const link = screen.getByRole('link', { name: 'Back to My courses' });
    expect(link.getAttribute('href')).toBe('/courses');
  });
});

describe('a reference for support', () => {
  it('is shown with the words that explain it', () => {
    renderInTheme(<LearnerMessage kind="error" requestId="req-42" {...NO_PATHS} />);
    expect(screen.getByText('req-42')).toBeTruthy();
    expect(screen.getByText(/give this reference to support/)).toBeTruthy();
  });

  it('of a missing server setting is for whoever runs the server, with nothing to press', () => {
    renderInTheme(<LearnerMessage kind="not_configured" requestId="config-1" {...PATHS} />);
    expect(screen.getByText('config-1')).toBeTruthy();
    expect(screen.getByText(LEARNER_COPY.not_configured.body)).toBeTruthy();
    expect(buttons()).toEqual(['Copy reference']);
  });

  it('is left out when there is none', () => {
    renderInTheme(<LearnerMessage kind="error" requestId={null} {...NO_PATHS} />);
    expect(screen.queryByText(/Reference/)).toBeNull();
  });
});

describe('a state in place of every page', () => {
  it('takes focus only when it replaces a page that had it', () => {
    renderInTheme(<LearnerStateScreen kind="signed_out" {...NO_PATHS} />);
    expect(document.activeElement).toBe(document.body);
    cleanup();
    requestStateFocus();
    renderInTheme(<LearnerStateScreen kind="signed_out" {...NO_PATHS} />);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.textContent).toContain('You are signed out');
  });
});

describe('a failure while drawing a page', () => {
  it('shows the digest, never the error text', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = Object.assign(new Error('token=abc secret detail'), { digest: 'dg-7' });
    renderInTheme(<LearnerErrorCard error={error} retry={vi.fn()} />);
    expect(screen.getByText('dg-7')).toBeTruthy();
    expect(document.body.textContent).not.toContain('secret detail');
  });

  it('retries with what the page was given', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const retry = vi.fn();
    renderInTheme(<LearnerErrorCard error={new Error('x')} retry={retry} />);
    screen.getByRole('button', { name: 'Try again' }).click();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
