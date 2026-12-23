import { expect, type Locator } from '@playwright/test';

/** The smallest side a control may have and still be easy to hit with a thumb. */
export const MIN_TOUCH_TARGET = 44;

/**
 * The area a tap can land on: the control's box, plus the invisible `::after` box the design
 * system adds around small controls on touch screens.
 */
function hitArea(control: Element): { width: number; height: number } {
  const box = control.getBoundingClientRect();
  const after = getComputedStyle(control, '::after');
  const grows = after.content !== 'none' && after.position === 'absolute';
  const extra = (inset: string): number => (grows ? Math.max(0, -Number.parseFloat(inset)) : 0);
  return {
    width: box.width + extra(after.left) + extra(after.right),
    height: box.height + extra(after.top) + extra(after.bottom),
  };
}

export async function expectTouchTarget(target: Locator, name: string): Promise<void> {
  const { width, height } = await target.evaluate(hitArea);
  expect(Math.round(width), `${name} width`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect(Math.round(height), `${name} height`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
}

/** No spot belongs to two of the controls, with their invisible areas counted. */
export async function expectNoSharedTaps(targets: Locator): Promise<void> {
  const shared = await targets.evaluateAll((controls) => {
    const areas = controls.map((control) => {
      const box = control.getBoundingClientRect();
      const after = getComputedStyle(control, '::after');
      const grows = after.content !== 'none' && after.position === 'absolute';
      const extra = (inset: string) => (grows ? Math.max(0, -Number.parseFloat(inset)) : 0);
      return {
        name: control.textContent,
        left: box.left - extra(after.left),
        right: box.right + extra(after.right),
        top: box.top - extra(after.top),
        bottom: box.bottom + extra(after.bottom),
      };
    });
    return areas.flatMap((a, index) =>
      areas
        .slice(index + 1)
        .filter(
          (b) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5,
        )
        .map((b) => `${a.name} and ${b.name}`),
    );
  });
  expect(shared, 'controls that share a spot').toEqual([]);
}

/**
 * The control as it is drawn is big enough for a thumb, with no invisible area counted: what a
 * narrow window with a mouse gets too. Soft, so one run names every control that is too small.
 */
export async function expectDrawnTouchSize(target: Locator, name: string): Promise<void> {
  const box = await target.boundingBox();
  expect
    .soft(Math.round(box?.height ?? 0), `${name} height`)
    .toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  expect
    .soft(Math.round(box?.width ?? 0), `${name} width`)
    .toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
}

/** A control drawn at touch size: its own box is tall enough, whatever the pointer is. */
export async function expectDrawnAtTouchSize(target: Locator, name: string): Promise<void> {
  const box = await target.boundingBox();
  expect(Math.round(box?.height ?? 0), `${name} height`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
}
