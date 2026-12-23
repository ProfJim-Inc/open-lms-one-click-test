import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { DateRangePicker } from '../DateRangePicker';
import { dateRangePickerExamples } from '../DateRangePicker.examples';
import type { DateRangePickerProps } from '../DateRangePicker.types';

const today = '2026-11-18';
const november = { start: '2026-11-01', end: '2026-11-30' };

function setup(props: Partial<DateRangePickerProps> = {}) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  const view = renderMaker(
    <DateRangePicker label="Date range" today={today} onChange={onChange} {...props} />,
  );
  return { user, onChange, ...view };
}

const trigger = () => screen.getByRole('button', { name: /^Date range/ });
const dialog = () => screen.getByRole('dialog', { name: 'Choose dates' });
const grid = () => within(dialog()).getByRole('grid');
const day = (name: string) => within(grid()).getByRole('gridcell', { name });
const title = () => within(dialog()).getByRole('heading');

describe('DateRangePicker trigger', () => {
  it('reads a preset range by the preset name, and a custom range by its dates', () => {
    const { rerender } = setup({ value: { start: '2026-11-12', end: today } });
    expect(trigger()).toHaveTextContent('Last 7 days');
    rerender(
      <DateRangePicker
        label="Date range"
        today={today}
        value={{ start: '2026-11-02', end: '2026-11-05' }}
      />,
    );
    expect(trigger()).toHaveTextContent('2–5 Nov 2026');
  });

  it('names the field by its label and range', () => {
    setup({ defaultValue: november });
    expect(trigger()).toHaveAccessibleName('Date range 1–30 Nov 2026');
    expect(trigger()).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the placeholder with no range', () => {
    setup();
    expect(trigger()).toHaveTextContent('Pick dates');
  });

  it('reads "Started: any date" with a prefix and no range, and the range once set', () => {
    const { rerender } = setup({ prefix: 'Started', allowAnyDate: true, value: null });
    expect(trigger()).toHaveTextContent('Started: any date');
    expect(trigger()).not.toHaveAttribute('data-active');
    rerender(
      <DateRangePicker
        label="Date range"
        today={today}
        prefix="Started"
        allowAnyDate
        value={{ start: '2026-11-12', end: today }}
      />,
    );
    expect(trigger()).toHaveTextContent('Started: Last 7 days');
    expect(trigger()).toHaveAttribute('data-active', 'true');
  });

  it('does not open while disabled', async () => {
    const { user } = setup({ disabled: true });
    await user.click(trigger());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('DateRangePicker popover', () => {
  it('opens a labelled dialog and focuses the range end in the month grid', async () => {
    const { user } = setup({ defaultValue: november });
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(grid()).toHaveAccessibleName('November 2026');
    expect(day('Monday, 30 November 2026')).toHaveFocus();
    expect(day('Monday, 30 November 2026')).toHaveAttribute('tabindex', '0');
    expect(day('Sunday, 1 November 2026')).toHaveAttribute('aria-selected', 'true');
    expect(day('Wednesday, 18 November 2026')).toHaveAttribute('aria-current', 'date');
  });

  // REGRESSION GUARD: up to ~4.3 s on a loaded 4-core CI runner; timed out at vitest's 5 s default
  // on 15 Dec 2026. The timeout is headroom for a busy runner, not an expected duration.
  it('moves by day, week, month and week edge from the keyboard', async () => {
    const { user } = setup();
    await user.click(trigger());
    expect(day('Wednesday, 18 November 2026')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowDown}');
    expect(day('Tuesday, 24 November 2026')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(day('Monday, 23 November 2026')).toHaveFocus();
    await user.keyboard('{End}');
    expect(day('Sunday, 29 November 2026')).toHaveFocus();
    await user.keyboard('{PageUp}');
    expect(title()).toHaveTextContent('October 2026');
    expect(day('Thursday, 29 October 2026')).toHaveFocus();
    await user.keyboard('{Shift>}{PageDown}{/Shift}');
    expect(title()).toHaveTextContent('October 2027');
  }, 20_000);

  it('picks start and end with Enter, applies, and returns focus to the trigger', async () => {
    const { user, onChange } = setup();
    await user.click(trigger());
    await user.keyboard('{Enter}');
    expect(screen.getByText('Pick the end date')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
    expect(dialog()).toHaveTextContent('18–20 Nov 2026 · 3 days');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({ start: '2026-11-18', end: '2026-11-20' }, null);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('18–20 Nov 2026');
  });

  it('closes on Escape without changing the range and restores focus', async () => {
    const { user, onChange } = setup({ defaultValue: november });
    await user.click(trigger());
    await user.keyboard('{ArrowLeft}{Enter}{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();
  });

  it('closes on an outside click and leaves focus where the user clicked', async () => {
    const { user } = setup();
    await user.click(trigger());
    await user.click(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).not.toHaveFocus();
  });

  it('applies a preset chip with its id', async () => {
    const { user, onChange } = setup();
    await user.click(trigger());
    const chip = screen.getByRole('button', { name: 'Last 7 days' });
    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({ start: '2026-11-12', end: today }, '7');
  });

  it('offers Any date first, pressed with no range, and clears the range on Apply', async () => {
    const onClear = vi.fn();
    const { user, onChange } = setup({ allowAnyDate: true, defaultValue: november, onClear });
    await user.click(trigger());
    const chips = within(screen.getByRole('group', { name: 'Quick ranges' })).getAllByRole(
      'button',
    );
    expect(chips[0]).toHaveTextContent('Any date');
    expect(chips[0]).toHaveAttribute('aria-pressed', 'false');
    await user.click(chips[0] as HTMLElement);
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveTextContent('Any date');
    await user.click(trigger());
    expect(screen.getByRole('button', { name: 'Any date' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(day('Thursday, 12 November 2026'));
    expect(screen.getByRole('button', { name: 'Any date' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('keeps Any date out unless asked for', async () => {
    const { user } = setup();
    await user.click(trigger());
    expect(screen.queryByRole('button', { name: 'Any date' })).toBeNull();
  });

  it('presses Custom for a hand-picked range and sends focus to the grid', async () => {
    const { user } = setup({ defaultValue: november });
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Custom' }));
    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'true');
    expect(day('Sunday, 1 November 2026')).toHaveFocus();
  });

  // REGRESSION GUARD: up to ~4.3 s on a loaded 4-core CI runner (15 Dec 2026), as close to vitest's
  // 5 s default as the keyboard walk above. The timeout is headroom, not an expected duration.
  it('previews the range while hovering the end', async () => {
    const { user } = setup();
    await user.click(trigger());
    await user.click(day('Tuesday, 10 November 2026'));
    fireEvent.mouseEnter(day('Friday, 13 November 2026'));
    expect(day('Wednesday, 11 November 2026')).toHaveAttribute('data-preview', 'true');
    expect(day('Friday, 13 November 2026')).toHaveAttribute('data-preview-end', 'true');
    expect(day('Wednesday, 11 November 2026')).toHaveAttribute('aria-selected', 'false');
    expect(day('Tuesday, 10 November 2026')).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseEnter(day('Saturday, 7 November 2026'));
    expect(day('Saturday, 7 November 2026')).toHaveAttribute('data-preview-end', 'true');
    expect(day('Tuesday, 10 November 2026')).not.toHaveAttribute('data-preview-end');
  }, 20_000);

  it('keeps min, max and disabled days out of reach', async () => {
    const { user, onChange } = setup({
      min: '2026-11-02',
      max: today,
      isDateDisabled: (d) => d === '2026-11-11',
    });
    await user.click(trigger());
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(day('Thursday, 19 November 2026')).toHaveAttribute('aria-disabled', 'true');
    await user.click(day('Wednesday, 11 November 2026'));
    expect(screen.getByText('Pick the start date')).toBeInTheDocument();
    await user.keyboard('{PageDown}');
    expect(day('Wednesday, 18 November 2026')).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('starts the week on the given day and speaks the locale', async () => {
    const { user } = setup({ weekStartsOn: 0, locale: 'es', defaultValue: november });
    await user.click(trigger());
    const headers = within(grid()).getAllByRole('columnheader');
    expect(headers[0]).toHaveAccessibleName('domingo');
    expect(title()).toHaveTextContent('noviembre de 2026');
  });

  it('keeps month buttons focused when they page the month', async () => {
    const { user } = setup();
    await user.click(trigger());
    const previous = screen.getByRole('button', { name: 'Previous month' });
    await user.click(previous);
    expect(title()).toHaveTextContent('October 2026');
    expect(previous).toHaveFocus();
  });

  it('declares the grid multi-selectable, as a range selects many days', async () => {
    const { user } = setup({ defaultValue: november });
    await user.click(trigger());
    expect(grid()).toHaveAttribute('aria-multiselectable', 'true');
  });

  it('blocks Apply for a range outside the limits and keeps it for correction', async () => {
    const { user, onChange } = setup({ defaultValue: november, max: today });
    await user.click(trigger());
    const apply = screen.getByRole('button', { name: 'Apply' });
    expect(apply).toBeDisabled();
    await user.click(apply);
    expect(onChange).not.toHaveBeenCalled();
    expect(day('Sunday, 1 November 2026')).toHaveAttribute('aria-selected', 'true');
  });

  it('still applies an unchanged range that is within the limits', async () => {
    const range = { start: '2026-11-01', end: '2026-11-14' };
    const { user, onChange } = setup({ defaultValue: range, max: today });
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith(range, null);
  });

  it('refuses a preset whose end is a disabled day', async () => {
    const { user, onChange } = setup({ isDateDisabled: (d) => d === today });
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Last 7 days' }));
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('has no serious axe violations while open', async () => {
    const { user } = setup({ defaultValue: november });
    await user.click(trigger());
    await act(async () => undefined);
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(dateRangePickerExamples)).toEqual([]);
  });
});
