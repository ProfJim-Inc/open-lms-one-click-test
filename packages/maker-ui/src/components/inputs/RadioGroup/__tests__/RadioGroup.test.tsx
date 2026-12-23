import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { RadioGroup } from '../RadioGroup';
import { radioGroupExamples } from '../RadioGroup.examples';

const OPTIONS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly', description: 'Mondays' },
  { value: 'month', label: 'Monthly', disabled: true },
  { value: 'never', label: 'Never' },
];

const radio = (name: string): HTMLElement => screen.getByRole('radio', { name });

describe('RadioGroup', () => {
  it('is a labelled radiogroup of custom radios', () => {
    renderMaker(<RadioGroup label="Digest" options={OPTIONS} />);
    expect(screen.getByRole('radiogroup', { name: 'Digest' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(document.querySelector('input[type="radio"]')).toBeNull();
  });

  it('puts only the selected radio, or the first enabled one, in the tab order', () => {
    const { rerender } = renderMaker(<RadioGroup label="Digest" options={OPTIONS} />);
    expect(radio('Daily')).toHaveAttribute('tabindex', '0');
    expect(radio('Weekly')).toHaveAttribute('tabindex', '-1');
    rerender(<RadioGroup label="Digest" options={OPTIONS} value="week" onChange={vi.fn()} />);
    expect(radio('Weekly')).toHaveAttribute('tabindex', '0');
    expect(radio('Weekly')).toHaveAttribute('aria-checked', 'true');
    expect(radio('Daily')).toHaveAttribute('tabindex', '-1');
  });

  it('selects on click', async () => {
    const onChange = vi.fn();
    renderMaker(<RadioGroup label="Digest" options={OPTIONS} onChange={onChange} />);
    await userEvent.click(radio('Weekly'));
    expect(onChange).toHaveBeenCalledWith('week');
    expect(radio('Weekly')).toHaveAttribute('aria-checked', 'true');
  });

  it('moves and selects with the arrows, skipping disabled and wrapping', async () => {
    const onChange = vi.fn();
    renderMaker(
      <RadioGroup label="Digest" options={OPTIONS} defaultValue="week" onChange={onChange} />,
    );
    await userEvent.tab();
    expect(radio('Weekly')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(radio('Never')).toHaveFocus();
    expect(radio('Never')).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(radio('Daily')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
    expect(radio('Weekly')).toHaveFocus();
    expect(onChange.mock.calls.map(([v]) => v)).toEqual(['never', 'day', 'never', 'week']);
  });

  it('selects the focused radio with Space', async () => {
    renderMaker(<RadioGroup label="Digest" options={OPTIONS} />);
    radio('Daily').focus();
    await userEvent.keyboard(' ');
    expect(radio('Daily')).toHaveAttribute('aria-checked', 'true');
  });

  it('ignores disabled options and a disabled group', async () => {
    const onChange = vi.fn();
    const { rerender } = renderMaker(
      <RadioGroup label="Digest" options={OPTIONS} onChange={onChange} />,
    );
    await userEvent.click(radio('Monthly'));
    expect(radio('Monthly')).toHaveAttribute('aria-disabled', 'true');
    rerender(<RadioGroup label="Digest" options={OPTIONS} onChange={onChange} disabled />);
    await userEvent.click(radio('Daily'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('describes an option with its description', () => {
    renderMaker(<RadioGroup label="Digest" options={OPTIONS} />);
    expect(radio('Weekly')).toHaveAccessibleDescription('Mondays');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(radioGroupExamples)).toEqual([]);
  });
});
