import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { computedColour } from '../../../../test/colour';
import { renderMaker } from '../../../../test/render';
import { makerAdditiveTokens } from '../../../../theme/tokens';
import { Lozenge } from '../Lozenge';
import { lozengeExamples } from '../Lozenge.examples';
import type { LozengeTone } from '../Lozenge.types';
import { CheckIcon } from '../../../../icons';

const TONES: readonly LozengeTone[] = ['neutral', 'info', 'success', 'warning', 'error'];

describe('Lozenge', () => {
  it('renders its label as text', () => {
    renderMaker(<Lozenge>Active</Lozenge>);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('defaults to the neutral tone', () => {
    renderMaker(<Lozenge>Draft</Lozenge>);
    expect(screen.getByText('Draft').closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'neutral',
    );
  });

  it.each(TONES)('paints the %s tone from the additive lozenge tokens', (tone) => {
    renderMaker(<Lozenge tone={tone}>{tone}</Lozenge>);
    const pill = screen.getByText(tone).closest('[data-tone]') as HTMLElement;
    const { bg, fg } = makerAdditiveTokens.lozenge[tone];
    expect(getComputedStyle(pill).backgroundColor).toBe(computedColour(bg));
    expect(getComputedStyle(pill).color).toBe(computedColour(fg));
  });

  it('draws a decorative dot when asked', () => {
    const { container } = renderMaker(<Lozenge dot>Live</Lozenge>);
    const dot = container.querySelector('[data-lozenge-dot]');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
  });

  it('places a leading icon and keeps it hidden from assistive tech', () => {
    const { container } = renderMaker(
      <Lozenge icon={<CheckIcon />} tone="success">
        Paid
      </Lozenge>,
    );
    expect(container.querySelector('[data-lozenge-icon]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('passes span attributes through', () => {
    renderMaker(<Lozenge title="Status: active">Active</Lozenge>);
    expect(screen.getByTitle('Status: active')).toBeInTheDocument();
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(lozengeExamples.group).toBe('Data');
    expect(await auditExampleSet(lozengeExamples)).toEqual([]);
  });
});
