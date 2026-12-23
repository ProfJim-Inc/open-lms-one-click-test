import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cardGridCss } from '../card-grid-css';
import { CardPages } from '../CardPages';

const PHONE = 328;
const LAPTOP = 988;

let resizeTo: (width: number) => void;

beforeEach(() => {
  class FakeObserver {
    constructor(told: (entries: unknown[]) => void) {
      resizeTo = (width) => act(() => told([{ contentRect: { width } }]));
    }
    observe(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal('ResizeObserver', FakeObserver);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (count: number) =>
  render(
    <CardPages
      label="Your courses"
      cards={Array.from({ length: count }, (_, index) => (
        <li key={index}>{index + 1}</li>
      ))}
    />,
  );
const arrow = (name: string) => screen.getByRole('button', { name });
const isOff = (name: string) => arrow(name).getAttribute('aria-disabled') === 'true';
/** The page that shows for each layout, narrowest first: the browser picks one of them. */
const words = () =>
  Object.fromEntries(
    [...screen.getByRole('status').children].map((each) => [
      each.getAttribute('data-words'),
      each.textContent,
    ]),
  );

describe('turning the cards over', () => {
  it('has the words of every layout ready before the size is known', () => {
    show(20);
    expect(words()).toEqual({
      '1': '1 of 10',
      '2': '1 of 5',
      '3': '1 of 4',
      '4': '1 of 3',
      '5': '1 of 2',
    });
    expect([isOff('Previous'), isOff('Next')]).toEqual([true, false]);
  });

  it('goes to the last page and back by what fits', () => {
    show(20);
    resizeTo(LAPTOP);
    fireEvent.click(arrow('Next'));
    expect(words()['5']).toBe('2 of 2');
    expect([isOff('Previous'), isOff('Next')]).toEqual([false, true]);
    fireEvent.click(arrow('Next'));
    expect(words()['5']).toBe('2 of 2');
    fireEvent.click(arrow('Previous'));
    expect(words()['5']).toBe('1 of 2');
  });

  it('stays on the page with the first card they saw when the window changes', () => {
    show(20);
    resizeTo(LAPTOP);
    fireEvent.click(arrow('Next'));
    resizeTo(PHONE);
    expect(words()['2']).toBe('3 of 5');
    expect(isOff('Next')).toBe(false);
  });

  it('shows no empty page when the list got shorter', () => {
    const { rerender } = show(20);
    resizeTo(LAPTOP);
    fireEvent.click(arrow('Next'));
    rerender(<CardPages label="Your courses" cards={[<li key="1">1</li>]} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('list', { name: 'Your courses' }).children).toHaveLength(1);
  });
});

describe('the style sheet of the cards', () => {
  const sheet = (count: number, first = 0) => cardGridCss(count, first, 'c').split('@container ');

  it('spreads eight over two even rows, and hides the arrows', () => {
    const widest = sheet(8).at(-1) ?? '';
    expect(widest).toContain('repeat(4,minmax(0,1fr))');
    expect(widest).toContain('[data-cards="c"] [data-turn]{display:none}');
  });

  it.each([0, 1, 8, 20])('keeps the place of two rows with %i cards', (count) => {
    expect(sheet(count)[0]).toContain('grid-template-rows:repeat(2,minmax(var(--card),auto))');
  });

  it('holds nothing of what is on the cards', () => {
    const { container } = render(
      <CardPages label="Your courses" cards={[<li key="1">{'</style><i>Fire safety'}</li>]} />,
    );
    const id = container.querySelector<HTMLElement>('[data-cards]')?.dataset.cards ?? '';
    expect(id).toMatch(/^\w+$/);
    expect(container.querySelector('style')?.textContent).toBe(cardGridCss(1, 0, id));
  });

  it('shows only the cards of the open page', () => {
    expect(sheet(20, 10).at(-1)).toContain(
      'li:nth-child(n+11):nth-child(-n+20){visibility:visible}',
    );
  });
});
