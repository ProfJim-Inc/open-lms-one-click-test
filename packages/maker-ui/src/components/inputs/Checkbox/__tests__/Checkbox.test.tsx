import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Checkbox } from '../Checkbox';
import { checkboxExamples } from '../Checkbox.examples';

describe('Checkbox', () => {
  it('is a labelled checkbox drawn by Maker, not the browser', () => {
    renderMaker(<Checkbox label="Send a copy" />);
    const box = screen.getByRole('checkbox', { name: 'Send a copy' });
    expect(box).not.toBeChecked();
    expect(box.nextElementSibling).toHaveAttribute('data-checkbox-box');
    expect(getComputedStyle(box).opacity).toBe('0');
  });

  it('toggles on click, on the label and with Space', async () => {
    const onChange = vi.fn();
    renderMaker(<Checkbox label="Send a copy" onChange={onChange} />);
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByText('Send a copy'));
    screen.getByRole('checkbox').focus();
    await userEvent.keyboard(' ');
    expect(onChange.mock.calls).toEqual([[true], [false], [true]]);
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('shows a check when checked and a dash when indeterminate', () => {
    const { rerender } = renderMaker(<Checkbox label="All" checked onChange={vi.fn()} />);
    const box = screen.getByRole('checkbox');
    expect(box.parentElement?.querySelector('[data-icon="check"]')).not.toBeNull();
    rerender(<Checkbox label="All" checked={false} indeterminate onChange={vi.fn()} />);
    expect(box).toBePartiallyChecked();
    expect(box.parentElement?.querySelector('[data-icon="minus"]')).not.toBeNull();
    rerender(<Checkbox label="All" checked={false} onChange={vi.fn()} />);
    expect(box).not.toBePartiallyChecked();
  });

  it('describes itself and respects disabled', async () => {
    const onChange = vi.fn();
    renderMaker(
      <Checkbox label="Archive" description="Hidden from lists" disabled onChange={onChange} />,
    );
    const box = screen.getByRole('checkbox');
    expect(box).toHaveAccessibleDescription('Hidden from lists');
    await userEvent.click(box);
    expect(onChange).not.toHaveBeenCalled();
    expect(box).toBeDisabled();
  });

  it('as a row, ticks from a click on the row away from its text', async () => {
    const onChange = vi.fn();
    renderMaker(
      <ul>
        <li>
          <Checkbox row label="Price talk" onChange={onChange} />
        </li>
      </ul>,
    );
    const box = screen.getByRole('checkbox', { name: 'Price talk' });
    const row = box.closest('label') as HTMLLabelElement;
    expect(row).toHaveAttribute('data-row', 'true');
    await userEvent.click(row);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(checkboxExamples)).toEqual([]);
  });
});
