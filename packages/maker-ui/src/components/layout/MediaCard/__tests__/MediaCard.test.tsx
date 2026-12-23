import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { MediaCard } from '../MediaCard';
import { mediaCardExamples } from '../MediaCard.examples';

const BASE = { image: '/cover.png', title: 'Pricing certification' };
const bar = (root: HTMLElement) => root.querySelector<HTMLElement>('[aria-hidden="true"] > i');

function RouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} data-router="" />;
}

describe('MediaCard', () => {
  it('is one link named by its title and meta, with a decorative picture', () => {
    const { container } = renderMaker(
      <MediaCard {...BASE} meta="188 learners · 33% done" href="/courses/1" />,
    );
    const link = screen.getByRole('link', {
      name: 'Pricing certification 188 learners · 33% done',
    });
    expect(link).toHaveAttribute('href', '/courses/1');
    expect(container.querySelector('img')).toHaveAttribute('src', '/cover.png');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders the link through a router component', () => {
    renderMaker(<MediaCard {...BASE} href="/courses/1" linkComponent={RouterLink} />);
    expect(screen.getByRole('link')).toHaveAttribute('data-router');
  });

  it('is a button that keyboard users can press when it has only onClick', async () => {
    const onClick = vi.fn();
    renderMaker(<MediaCard {...BASE} onClick={onClick} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Pricing certification' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('fills a stretched card, and lets long names wrap', () => {
    renderMaker(<MediaCard {...BASE} meta="1 learner" href="/courses/1" />);
    expect(getComputedStyle(screen.getByRole('link')).height).toBe('100%');
    for (const text of ['Pricing certification', '1 learner']) {
      expect(getComputedStyle(screen.getByText(text)).overflowWrap).toBe('anywhere');
    }
  });

  it('names the link by its type, state and note too', () => {
    renderMaker(
      <MediaCard {...BASE} label="Video" meta="Draft" note="2 learners · 50% done" href="/c/1" />,
    );
    expect(
      screen.getByRole('link', { name: 'Pricing certification Video Draft 2 learners · 50% done' }),
    ).toBeTruthy();
  });

  // In a grid that gives each card three rows of subgrid, a row's titles and feet share rows.
  it.each([
    ['with a label', { label: 'Video' }],
    ['without one', {}],
  ])('lays out picture, title and foot as three rows of a subgrid %s', (_, label) => {
    const { container } = renderMaker(
      <MediaCard {...BASE} {...label} meta="1 learner" progress={0.5} href="/c/1" />,
    );
    for (const box of [container.firstElementChild, screen.getByRole('link')]) {
      expect(getComputedStyle(box as Element).gridTemplateRows).toBe('subgrid');
      expect(getComputedStyle(box as Element).gridRow).toBe('span 3');
    }
    // Title and foot are rows of the link itself, and the bar sits at the very foot.
    const room = bar(container)?.parentElement?.parentElement as HTMLElement;
    const foot = room.parentElement as HTMLElement;
    expect(screen.getByText('Pricing certification').parentElement).toBe(screen.getByRole('link'));
    expect(foot.parentElement).toBe(screen.getByRole('link'));
    expect(foot).toContainElement(screen.getByText('1 learner'));
    expect(getComputedStyle(foot).borderTopStyle).toBe('solid');
    expect(getComputedStyle(room).marginTop).toBe('auto');
  });

  it('keeps the room of a bar it has nothing for, and draws none in it', () => {
    const { container } = renderMaker(<MediaCard {...BASE} meta="Draft" progress={null} />);
    const track = container.querySelector<HTMLElement>('[aria-hidden="true"]');
    expect(track).not.toBeNull();
    expect(getComputedStyle(track as HTMLElement).visibility).toBe('hidden');
    expect(bar(container)).toBeNull();
  });

  it('is static with neither', () => {
    renderMaker(<MediaCard {...BASE} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    [0, '0%'],
    [0.64, '64%'],
    [1.4, '100%'],
    [-1, '0%'],
  ])('draws progress %s as a %s bar', (progress, width) => {
    const { container } = renderMaker(<MediaCard {...BASE} progress={progress} />);
    expect(bar(container)?.style.width).toBe(width);
  });

  it('draws no bar without progress and passes the variant to the card', () => {
    const { container } = renderMaker(<MediaCard {...BASE} variant="elevated" />);
    expect(bar(container)).toBeNull();
    expect(container.firstElementChild).toHaveClass('MuiPaper-elevated');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(mediaCardExamples)).toEqual([]);
  });
});
