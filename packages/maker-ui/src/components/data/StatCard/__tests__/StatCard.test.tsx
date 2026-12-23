import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { StatCard } from '../StatCard';
import { statCardExamples } from '../StatCard.examples';
import { CheckIcon } from '../../../../icons';

const pct: Intl.NumberFormatOptions = { style: 'percent' };

describe('StatCard', () => {
  it('shows the label and the final value for assistive tech', () => {
    renderMaker(<StatCard label="Active students" value={1284} locale="en-US" />);
    expect(screen.getByText('Active students')).toBeInTheDocument();
    expect(screen.getByText('1,284', { selector: '[role="status"]' })).toBeInTheDocument();
  });

  it('becomes one link with href, through a router link when given', () => {
    function RouterLink(props: { href: string; children?: unknown }) {
      return <a {...(props as object)} data-router="yes" />;
    }
    renderMaker(
      <StatCard
        label="Needs review"
        value={6}
        href="/sessions?status=needs_review"
        linkComponent={RouterLink}
      />,
    );
    const link = screen.getByRole('link', { name: /Needs review/ });
    expect(link).toHaveAttribute('href', '/sessions?status=needs_review');
    expect(link).toHaveAttribute('data-router', 'yes');
    expect(link).toHaveAttribute('data-stat-link');
  });

  it('is not a link without href', () => {
    renderMaker(<StatCard label="Topics" value={42} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows an unknown value as a dash, never 0', () => {
    const { container } = renderMaker(<StatCard label="Avg. minutes" value={null} />);
    expect(container.querySelector('[data-stat-value]')).toHaveTextContent('—');
    expect(container.querySelector('[data-stat-value]')).not.toHaveTextContent('0');
  });

  it('formats the value with formatValue over format', () => {
    const tiny = (value: number) => (value > 0 && value < 0.005 ? '<$0.01' : `$${value}`);
    renderMaker(<StatCard label="Spend" value={0.003} format={pct} formatValue={tiny} />);
    expect(screen.getByText('<$0.01', { selector: '[role="status"]' })).toBeInTheDocument();
  });

  it('adds the unit after the value', () => {
    renderMaker(<StatCard label="Avg. minutes" value={18} unit="min" locale="en-US" />);
    expect(screen.getByText('min')).toBeInTheDocument();
  });

  it('reads a rise as a sentence and hides the signed pill', () => {
    const { container } = renderMaker(
      <StatCard
        label="Active students"
        value={1284}
        locale="en-US"
        delta={{ value: 0.06, format: pct, period: 'on last week' }}
      />,
    );
    const pill = container.querySelector('[data-stat-delta]') as HTMLElement;
    expect(pill).toHaveAttribute('data-tone', 'positive');
    expect(pill.querySelector('[aria-hidden="true"]')).toHaveTextContent('+6%');
    expect(screen.getByText('Up 6% on last week')).toBeInTheDocument();
  });

  it('tones a rise as negative when down is good', () => {
    const { container } = renderMaker(
      <StatCard
        label="Flagged sessions"
        value={9}
        locale="en-US"
        delta={{ value: 4, goodDirection: 'down', period: 'on last week' }}
      />,
    );
    expect(container.querySelector('[data-stat-delta]')).toHaveAttribute('data-tone', 'negative');
    expect(screen.getByText('Up 4 on last week')).toBeInTheDocument();
  });

  it('reads no change for a flat delta', () => {
    renderMaker(<StatCard label="Schools" value={12} locale="en-US" delta={{ value: 0 }} />);
    expect(screen.getByText('No change')).toBeInTheDocument();
  });

  it('renders the note, the icon tile and the sparkline slot', () => {
    const { container } = renderMaker(
      <StatCard
        label="Sessions"
        value={3610}
        note="412 today"
        icon={<CheckIcon />}
        iconTone="lilac"
        sparkline={<svg data-testid="spark" aria-hidden="true" />}
      />,
    );
    expect(screen.getByText('412 today')).toBeInTheDocument();
    expect(container.querySelector('[data-stat-icon]')).toHaveAttribute('data-tone', 'lilac');
    expect(screen.getByTestId('spark')).toBeInTheDocument();
  });

  describe('loading', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('announces loading and shows the stat-card skeleton after the delay', () => {
      const { container } = renderMaker(<StatCard label="Active students" value={null} loading />);
      expect(screen.getByText('Loading Active students')).toHaveAttribute('role', 'status');
      act(() => vi.advanceTimersByTime(400));
      expect(container.querySelector('[data-stat-card="skeleton"]')).toBeInTheDocument();
      expect(container.querySelector('[data-stat-value]')).toBeNull();
    });
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(statCardExamples.group).toBe('Data');
    expect(await auditExampleSet(statCardExamples)).toEqual([]);
  });
});
