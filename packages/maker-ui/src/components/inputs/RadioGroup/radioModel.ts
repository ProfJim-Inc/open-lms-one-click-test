import type { RadioOption } from './RadioGroup.types';

const STEPS: Record<string, 1 | -1> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/** +1 / -1 for an arrow key, or null. */
export function arrowStep(key: string): 1 | -1 | null {
  return STEPS[key] ?? null;
}

/** Next enabled option, wrapping; shared with every roving-focus list. */
export { nextEnabled } from '../../internal/roving';

/** The option in the tab order: the selected one, else the first enabled one. */
export function tabStop(options: readonly RadioOption[], value: string | undefined): number {
  const selected = options.findIndex((o) => o.value === value && !o.disabled);
  return selected >= 0 ? selected : options.findIndex((o) => !o.disabled);
}
