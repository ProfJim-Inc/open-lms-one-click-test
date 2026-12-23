import { describe, expect, it } from 'vitest';
import { revealDelta } from '../revealInList';

const box = (top: number, bottom: number) => ({ top, bottom });

describe('revealDelta (scroll the list, never the page)', () => {
  it('leaves a fully visible option alone', () => {
    expect(revealDelta(box(100, 420), box(140, 180))).toBe(0);
  });

  it('scrolls up by the hidden part above the list', () => {
    expect(revealDelta(box(100, 420), box(80, 120))).toBe(-20);
  });

  it('scrolls down by the hidden part below the list', () => {
    expect(revealDelta(box(100, 420), box(400, 440))).toBe(20);
  });
});
