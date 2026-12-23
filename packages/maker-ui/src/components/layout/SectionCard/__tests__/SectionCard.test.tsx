import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { computedColour } from '../../../../test/colour';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme';
import { SectionCard } from '../SectionCard';
import { sectionCardExamples } from '../SectionCard.examples';

describe('SectionCard', () => {
  it('is a region named by its level-2 title', () => {
    renderMaker(
      <SectionCard title="Languages" description="English is always on.">
        <p>Body</p>
      </SectionCard>,
    );
    const region = screen.getByRole('region', { name: 'Languages' });
    expect(region.tagName).toBe('SECTION');
    expect(screen.getByRole('heading', { level: 2, name: 'Languages' })).toBeInTheDocument();
    expect(screen.getByText('English is always on.')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('takes a heading level and an actions slot', () => {
    renderMaker(
      <SectionCard title="Seats" headingLevel={3} actions={<button type="button">Edit</button>} />,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Seats' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('marks a danger zone with the error edge and heading colour', () => {
    renderMaker(<SectionCard tone="danger" title="Delete theme" />);
    const region = screen.getByRole('region', { name: 'Delete theme' });
    expect(region).toHaveAttribute('data-tone', 'danger');
    const red = computedColour(makerTokens.status.error.border);
    expect(getComputedStyle(region).borderTopColor).toBe(red);
    const heading = screen.getByRole('heading', { name: 'Delete theme' });
    expect(getComputedStyle(heading).color).toBe(computedColour(makerTokens.status.error.fg));
  });

  it('passes root attributes through and skips an empty body', () => {
    const { container } = renderMaker(<SectionCard title="Contact" id="contact" />);
    const region = container.querySelector('section') as HTMLElement;
    expect(region).toHaveAttribute('id', 'contact');
    expect(region.children).toHaveLength(1);
  });

  it('keeps a numeric zero in description, actions and body', () => {
    renderMaker(
      <SectionCard title="Balance" description={0} actions={0}>
        {0}
      </SectionCard>,
    );
    const region = screen.getByRole('region', { name: 'Balance' });
    expect(within(region).getAllByText('0')).toHaveLength(3);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(sectionCardExamples)).toEqual([]);
  });
});
