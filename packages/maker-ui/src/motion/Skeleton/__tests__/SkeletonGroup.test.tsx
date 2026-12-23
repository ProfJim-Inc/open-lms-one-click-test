import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { stubReducedMotion } from '../../__tests__/helpers/matchMedia';
import { motionDurations } from '../../motion.tokens';
import { MotionPreference } from '../../shared/MotionPreference';
import { Skeleton } from '../Skeleton';
import { SkeletonGroup } from '../SkeletonGroup';
import type { SkeletonGroupProps } from '../Skeleton.types';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function group(props: Partial<SkeletonGroupProps>) {
  return (
    <SkeletonGroup
      loading
      label="students"
      fallback={<Skeleton variant="text" lines={2} />}
      {...props}
    >
      <p>Ada Lovelace</p>
    </SkeletonGroup>
  );
}

const allBlocks = (): Element[] => Array.from(document.querySelectorAll('[data-maker-skeleton]'));
const skeletons = (): Element[] =>
  allBlocks().filter((block) => !block.closest('[aria-hidden][data-phase="waiting"]'));
const wrapper = (): HTMLElement => screen.getByTestId('maker-skeleton-group');
const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('SkeletonGroup', () => {
  it('shows the skeleton at once on first mount: a page never paints a blank region', () => {
    renderMaker(group({}));
    expect(skeletons()).toHaveLength(2);
    expect(wrapper()).toHaveAttribute('data-phase', 'skeleton');
  });

  it('on a reload, shows no skeleton before the delay', () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    advance(299);
    expect(skeletons()).toHaveLength(0);
  });

  it("on a reload, reserves the skeleton's space while waiting, so the height never collapses", () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    expect(allBlocks()).toHaveLength(2);
    expect(allBlocks()[0]?.closest('[data-phase]')).toHaveAttribute('data-phase', 'waiting');
  });

  it('on a reload, shows the skeleton after the default 300ms delay', () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    advance(300);
    expect(skeletons()).toHaveLength(2);
  });

  it('honours a custom delay on a reload', () => {
    const { rerender } = renderMaker(group({ loading: false, delay: 0 }));
    rerender(group({ loading: true, delay: 0 }));
    expect(skeletons()).toHaveLength(2);
  });

  it('announces a polite loading label and marks the region busy', () => {
    renderMaker(group({}));
    expect(screen.getByRole('status')).toHaveTextContent('Loading students');
    expect(wrapper()).toHaveAttribute('aria-busy', 'true');
  });

  it('never flashes the skeleton when a reload ends before the delay', () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    advance(100);
    rerender(group({ loading: false }));
    advance(400);
    expect(skeletons()).toHaveLength(0);
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('replaces the skeleton with the content in one frame: no overlap, no empty gap', () => {
    const { rerender } = renderMaker(group({}));
    advance(300);
    rerender(group({ loading: false }));
    expect(skeletons()).toHaveLength(0);
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(wrapper()).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('fades the content in, and settles', () => {
    const { rerender } = renderMaker(group({}));
    advance(300);
    rerender(group({ loading: false }));
    expect(wrapper()).toHaveAttribute('data-phase', 'entering');
    expect(screen.getByText('Ada Lovelace').parentElement).toHaveAttribute('data-motion', 'reveal');
    advance(motionDurations.emphasised);
    expect(wrapper()).toHaveAttribute('data-phase', 'content');
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('shows a fast reload as is, with no entrance', () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    rerender(group({ loading: false }));
    expect(screen.getByText('Ada Lovelace').parentElement).toHaveAttribute('data-motion', 'none');
  });

  it('hides the content while loading', () => {
    renderMaker(group({}));
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
  });

  it('swaps straight to the content under reduced motion', () => {
    stubReducedMotion(true);
    const { rerender } = renderMaker(group({}));
    advance(300);
    rerender(group({ loading: false }));
    expect(skeletons()).toHaveLength(0);
    expect(wrapper()).toHaveAttribute('data-phase', 'content');
  });

  it('waits again when loading restarts', () => {
    const { rerender } = renderMaker(group({ loading: false }));
    rerender(group({ loading: true }));
    expect(skeletons()).toHaveLength(0);
    advance(300);
    expect(skeletons()).toHaveLength(2);
  });

  it('keeps the loading status outside the busy region', () => {
    renderMaker(group({}));
    expect(wrapper()).not.toContainElement(screen.getByRole('status'));
  });

  it('ends a running entrance at once when reduced motion turns on', () => {
    const tree = (props: Partial<SkeletonGroupProps>, reducedMotion: boolean) => (
      <MotionPreference reducedMotion={reducedMotion}>{group(props)}</MotionPreference>
    );
    const { rerender } = renderMaker(tree({}, false));
    advance(300);
    rerender(tree({ loading: false }, false));
    expect(wrapper()).toHaveAttribute('data-phase', 'entering');
    rerender(tree({ loading: false }, true));
    expect(wrapper()).toHaveAttribute('data-phase', 'content');
  });

  it('passes its height to the content when asked to fill (a card beside a taller one)', () => {
    renderMaker(group({ loading: false, fill: true }));
    expect(wrapper()).toHaveAttribute('data-fill', 'true');
    expect(screen.getByText('Ada Lovelace').parentElement).toHaveAttribute('data-fill', 'true');
  });

  it('passes its height to the skeleton too, so a loading card fills the same cell', () => {
    const { container } = renderMaker(group({ fill: true }));
    expect(container.querySelector('[aria-hidden="true"][data-phase]')).toHaveAttribute(
      'data-fill',
      'true',
    );
  });

  it('keeps its own height by default', () => {
    renderMaker(group({ loading: false }));
    expect(wrapper()).not.toHaveAttribute('data-fill');
  });
});
