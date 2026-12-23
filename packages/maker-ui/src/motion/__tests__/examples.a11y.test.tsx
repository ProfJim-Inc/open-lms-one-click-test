import { describe, expect, it } from 'vitest';
import { ExamplePreviewProvider } from '../../examples/preview';
import type { MakerExampleSet } from '../../examples/types';
import { seriousAxeViolations } from '../../test/axe';
import { countUpExamples } from '../CountUp/CountUp.examples';
import { revealExamples } from '../Reveal/Reveal.examples';
import { skeletonExamples } from '../Skeleton/Skeleton.examples';
import { renderMaker } from './helpers/render';

const SETS: readonly MakerExampleSet[] = [skeletonExamples, revealExamples, countUpExamples];

const cases = SETS.flatMap((set) =>
  set.examples.flatMap((example) => [false, true].map((loading) => ({ set, example, loading }))),
);

describe('motion examples', () => {
  it('all sit in the Motion group', () => {
    expect(SETS.every((set) => set.group === 'Motion')).toBe(true);
  });

  it.each(cases)(
    '$set.component / $example.title (loading: $loading) has no serious axe violations',
    async ({ example, loading }) => {
      const { container } = renderMaker(
        <ExamplePreviewProvider value={{ loading }}>{example.render()}</ExamplePreviewProvider>,
      );
      expect(await seriousAxeViolations(container)).toEqual([]);
    },
  );
});
