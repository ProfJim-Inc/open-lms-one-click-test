import { describe, expect, it } from 'vitest';
import { fitPopover, isCramped, viewportRoom } from '../popoverFit';

// A phone held sideways: 360px tall, with the trigger in the middle.
const SIDEWAYS = { above: 144, below: 144, whole: 344 };

describe('a popover with no usable room beside its trigger', () => {
  it('counts the viewport between its 8px margins as the room to lie in', () => {
    expect(viewportRoom(360)).toBe(344);
  });

  it('is cramped when neither side can show a search field and two rows', () => {
    expect(isCramped(SIDEWAYS, 390)).toBe(true);
  });

  it('may then take the whole viewport instead of one side', () => {
    expect(fitPopover(SIDEWAYS, 390).maxHeight).toBe(344);
  });

  it('stays beside the trigger while one side is usable', () => {
    const space = { above: 100, below: 220, whole: 380 };
    expect(isCramped(space, 390)).toBe(false);
    expect(fitPopover(space, 390)).toEqual({ placement: 'bottom-start', maxHeight: 220 });
  });

  it('stays beside the trigger when what it prefers fits', () => {
    expect(isCramped({ above: 150, below: 150, whole: 350 }, 120)).toBe(false);
  });

  it('is never cramped when the viewport was not measured', () => {
    expect(isCramped({ above: 144, below: 144 }, 390)).toBe(false);
    expect(fitPopover({ above: 144, below: 144 }, 390).maxHeight).toBe(144);
  });
});
