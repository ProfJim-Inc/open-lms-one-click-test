import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { SegmentedTabs } from '../SegmentedTabs';
import { segmentedTabsExamples } from '../SegmentedTabs.examples';
import type { SegmentedTab } from '../SegmentedTabs.types';

const ITEMS: readonly SegmentedTab[] = [
  { value: 'learners', label: 'Learners', count: 864, controls: 'panel-learners' },
  { value: 'teachers', label: 'Teachers', count: 12_480 },
  { value: 'archived', label: 'Archived', disabled: true },
  { value: 'admins', label: 'Admins' },
];

const tab = (name: string | RegExp) => screen.getByRole('tab', { name });

describe('SegmentedTabs', () => {
  it('is a tablist of tabs named with their counts', () => {
    renderMaker(<SegmentedTabs aria-label="People" items={ITEMS} />);
    expect(screen.getByRole('tablist', { name: 'People' })).toBeInTheDocument();
    expect(tab('Learners 864')).toHaveAttribute('aria-controls', 'panel-learners');
    expect(tab('Teachers 12,480')).toBeInTheDocument();
    expect(tab('Archived')).toHaveAttribute('aria-disabled', 'true');
  });

  it('selects the first enabled tab by default and gives it the only tab stop', () => {
    renderMaker(<SegmentedTabs aria-label="People" items={ITEMS} />);
    expect(tab(/Learners/)).toHaveAttribute('aria-selected', 'true');
    const stops = screen.getAllByRole('tab').filter((t) => t.tabIndex === 0);
    expect(stops).toEqual([tab(/Learners/)]);
    expect(tab(/Learners/).querySelector('[data-icon="check"]')).not.toBeNull();
  });

  it('moves and selects with arrows, Home and End, skipping disabled tabs', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderMaker(<SegmentedTabs aria-label="People" items={ITEMS} onChange={onChange} />);
    await user.tab();
    expect(tab(/Learners/)).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(tab('Admins')).toHaveFocus();
    expect(tab('Admins')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(tab(/Learners/)).toHaveFocus();
    await user.keyboard('{End}');
    expect(tab('Admins')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(onChange.mock.calls.map(([v]) => v)).toEqual([
      'teachers',
      'admins',
      'learners',
      'admins',
      'learners',
    ]);
  });

  it('only moves focus in manual mode until Enter or Space', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderMaker(
      <SegmentedTabs aria-label="People" items={ITEMS} activation="manual" onChange={onChange} />,
    );
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(tab(/Teachers/)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('teachers');
  });

  it('ignores clicks on a disabled tab and follows a controlled value', async () => {
    const onChange = vi.fn();
    const { rerender } = renderMaker(
      <SegmentedTabs aria-label="People" items={ITEMS} value="teachers" onChange={onChange} />,
    );
    await userEvent.click(tab('Archived'));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(tab('Admins'));
    expect(onChange).toHaveBeenCalledWith('admins');
    expect(tab(/Teachers/)).toHaveAttribute('aria-selected', 'true');
    rerender(<SegmentedTabs aria-label="People" items={ITEMS} value="admins" />);
    expect(tab('Admins')).toHaveAttribute('aria-selected', 'true');
  });

  it('scrolls sideways inside its box instead of widening the page', () => {
    renderMaker(<SegmentedTabs aria-label="People" items={ITEMS} />);
    const list = screen.getByRole('tablist');
    expect(list).toHaveStyle({ overflowX: 'auto', flexWrap: 'nowrap', minWidth: '0' });
  });

  it('is a pill row with a check on the selected tab by default', () => {
    renderMaker(<SegmentedTabs aria-label="People" items={ITEMS} />);
    expect(screen.getByRole('tablist')).not.toHaveAttribute('data-variant');
    expect(tab('Learners 864').querySelector('svg')).not.toBeNull();
  });

  it('as segmented, marks the track for equal columns and shows selection by fill alone', async () => {
    const onChange = vi.fn();
    renderMaker(
      <SegmentedTabs aria-label="Source" items={ITEMS} variant="segmented" onChange={onChange} />,
    );
    expect(screen.getByRole('tablist')).toHaveAttribute('data-variant', 'segmented');
    expect(tab('Learners 864').querySelector('svg')).toBeNull();
    await userEvent.click(tab('Teachers 12,480'));
    expect(onChange).toHaveBeenCalledWith('teachers');
    expect(tab('Archived')).toHaveAttribute('aria-disabled', 'true');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(segmentedTabsExamples)).toEqual([]);
  });
});
