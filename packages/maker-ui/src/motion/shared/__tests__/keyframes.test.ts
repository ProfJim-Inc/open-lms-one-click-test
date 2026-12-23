import { describe, expect, it } from 'vitest';
import { fadeIn, riseIn } from '../keyframes';

describe('Maker entrance keyframes', () => {
  it('fadeIn only fades: content swapped in for its skeleton never moves or overflows a scroller', () => {
    expect(fadeIn.styles).toMatch(/opacity:\s*0/);
    expect(fadeIn.styles).not.toMatch(/transform/);
  });

  it('riseIn fades and rises, for content that is new to the page', () => {
    expect(riseIn.styles).toMatch(/translateY/);
  });
});
