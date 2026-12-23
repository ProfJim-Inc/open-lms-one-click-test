import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { seriousAxeViolations } from '../../test/axe';
import { flattenColours } from '../foundations/FoundationParts';
import { foundationsExamples } from '../Foundations.examples';
import { MakerProvider } from '../MakerProvider';
import { makerTokens } from '../tokens';

describe('Foundations examples', () => {
  it('sit in the Foundations group', () => {
    expect(foundationsExamples.group).toBe('Foundations');
  });

  it('flattens nested colour groups into token paths', () => {
    const flat = flattenColours(makerTokens.status);
    expect(flat).toContainEqual(['info.fg', makerTokens.status.info.fg]);
  });

  it('shows one swatch per surface token', () => {
    const surface = foundationsExamples.examples[0];
    if (!surface) {
      throw new Error('foundations examples are empty');
    }
    const { getByText } = render(<MakerProvider>{surface.render()}</MakerProvider>);
    expect(getByText('page')).toBeInTheDocument();
  });

  it.each(foundationsExamples.examples.map((e) => [e.title, e] as const))(
    '%s has no serious axe violations',
    async (_title, example) => {
      const { container } = render(<MakerProvider>{example.render()}</MakerProvider>);
      expect(await seriousAxeViolations(container)).toEqual([]);
    },
  );
});
