import type { MakerExampleGroup, MakerExampleSet } from '../../src/examples';

// Every `<Name>.examples.tsx` in the package; each exports one or more MakerExampleSets.
const modules = import.meta.glob<Record<string, unknown>>('../../src/**/*.examples.tsx', {
  eager: true,
});

/** Nav order of the design-system sections. */
export const GROUP_ORDER: readonly MakerExampleGroup[] = [
  'Foundations',
  'Motion',
  'Actions',
  'Inputs',
  'Selects',
  'Pickers',
  'Overlays',
  'Navigation',
  'Data',
  'Layout',
  'Shell',
];

function isExampleSet(value: unknown): value is MakerExampleSet {
  const set = value as Partial<MakerExampleSet> | null;
  return Boolean(set && typeof set.group === 'string' && Array.isArray(set.examples));
}

/** All example sets found by the glob. */
export function collectSets(source = modules): MakerExampleSet[] {
  return Object.values(source).flatMap((mod) => Object.values(mod).filter(isExampleSet));
}

/** Sets grouped by section, in nav order; empty sections are dropped. */
export function groupSets(
  sets: readonly MakerExampleSet[],
): Array<[MakerExampleGroup, MakerExampleSet[]]> {
  return GROUP_ORDER.map((group): [MakerExampleGroup, MakerExampleSet[]] => [
    group,
    sets
      .filter((set) => set.group === group)
      .sort((a, b) => a.component.localeCompare(b.component)),
  ]).filter(([, list]) => list.length > 0);
}
