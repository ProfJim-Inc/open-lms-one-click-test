const TABBABLE = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  '[contenteditable="true"]',
  '[tabindex]',
].join(',');

const FIELD = 'input:not([type="hidden"]), select, textarea, [contenteditable="true"]';

function usable(el: HTMLElement): boolean {
  const disabled = (el as HTMLButtonElement).disabled === true;
  // A layout can hide a control with CSS; focus sent to it would go nowhere. jsdom has no layout.
  const drawn = typeof el.checkVisibility !== 'function' || el.checkVisibility();
  return !disabled && drawn && el.tabIndex >= 0 && el.closest('[inert], [hidden]') === null;
}

/** Controls inside `root` that Tab can reach, in DOM order. */
export function tabbables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter(usable);
}

/** The first enabled form field inside `root`, or null. */
export function firstField(root: HTMLElement): HTMLElement | null {
  return Array.from(root.querySelectorAll<HTMLElement>(FIELD)).find(usable) ?? null;
}

/** Index Tab should wrap to inside a trap of `count` controls, or null to let Tab move. */
export function trapTarget(count: number, index: number, shift: boolean): number | null {
  if (index < 0) {
    return shift ? count - 1 : 0;
  }
  if (shift) {
    return index === 0 ? count - 1 : null;
  }
  return index === count - 1 ? 0 : null;
}
