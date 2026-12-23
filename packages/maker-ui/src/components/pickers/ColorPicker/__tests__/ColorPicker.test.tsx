import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { ColorPicker } from '../ColorPicker';
import { colorPickerExamples } from '../ColorPicker.examples';
import type { ColorPickerProps } from '../ColorPicker.types';

const palette = [
  { value: '#10515A', label: 'Teal' },
  { value: '#A9803E', label: 'Gold' },
  { value: '#FFFFFF', label: 'White' },
];

function setup(props: Partial<ColorPickerProps> = {}) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  renderMaker(
    <ColorPicker
      label="Primary accent"
      palette={palette}
      defaultValue="#10515A"
      onChange={onChange}
      {...props}
    />,
  );
  return { user, onChange };
}

const hex = () => screen.getByRole('textbox', { name: 'Hex colour' });
const themeGroup = () => screen.getByRole('radiogroup', { name: 'Theme colours' });
const swatch = (name: string) => within(themeGroup()).getByRole('radio', { name });

describe('ColorPicker swatches', () => {
  it('is a labelled group whose swatches are a radio group with one tab stop', () => {
    setup();
    expect(screen.getByRole('group', { name: 'Primary accent' })).toBeInTheDocument();
    expect(swatch('Teal')).toHaveAttribute('aria-checked', 'true');
    expect(swatch('Teal')).toHaveAttribute('tabindex', '0');
    expect(swatch('Gold')).toHaveAttribute('tabindex', '-1');
  });

  it('moves and picks with arrows, Home and End, wrapping at the ends', async () => {
    const { user, onChange } = setup();
    swatch('Teal').focus();
    await user.keyboard('{ArrowRight}');
    expect(swatch('Gold')).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('#A9803E');
    await user.keyboard('{End}');
    expect(swatch('White')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(swatch('Teal')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{Home}');
    expect(swatch('Teal')).toHaveAttribute('aria-checked', 'true');
  });

  it('fills the hex field and preview when a swatch is clicked', async () => {
    const { user, onChange } = setup();
    await user.click(swatch('Gold'));
    expect(onChange).toHaveBeenCalledWith('#A9803E');
    expect(hex()).toHaveValue('#A9803E');
  });

  it('shows recent colours as their own group and hides it when empty', () => {
    setup({ recent: ['#123456'] });
    const recent = screen.getByRole('radiogroup', { name: 'Recent' });
    expect(within(recent).getByRole('radio', { name: '#123456' })).toBeInTheDocument();
  });

  it('has no recent group without recent colours', () => {
    setup();
    expect(screen.queryByRole('radiogroup', { name: 'Recent' })).toBeNull();
  });
});

describe('ColorPicker recent example', () => {
  it('keeps the recent order while arrows walk it, so every swatch is reachable', async () => {
    const user = userEvent.setup();
    const example = colorPickerExamples.examples.find((e) => e.title === 'With recent colours');
    const Example = example?.render ?? (() => <div />);
    renderMaker(<Example />);
    const recent = within(screen.getByRole('radiogroup', { name: 'Recent' })).getAllByRole('radio');
    const last = recent[recent.length - 1];
    recent[0]?.focus();
    await user.keyboard('{ArrowRight}'.repeat(recent.length - 1));
    expect(last).toHaveFocus();
    expect(last).toHaveAttribute('aria-checked', 'true');
    await user.tab();
    const after = within(screen.getByRole('radiogroup', { name: 'Recent' })).getAllByRole('radio');
    expect(after[0]).toHaveAccessibleName(last?.getAttribute('aria-label') ?? '');
  });
});

describe('ColorPicker hex field', () => {
  it('commits a valid hex as it is typed, normalised', async () => {
    const { user, onChange } = setup();
    await user.clear(hex());
    await user.type(hex(), '#fff');
    expect(onChange).toHaveBeenLastCalledWith('#FFFFFF');
    expect(swatch('White')).toHaveAttribute('aria-checked', 'true');
    await user.tab();
    expect(hex()).toHaveValue('#FFFFFF');
  });

  it('flags an invalid hex on Enter or blur, and clears the flag on the next edit', async () => {
    const { user, onChange } = setup();
    await user.clear(hex());
    await user.type(hex(), '#12{Enter}');
    expect(hex()).toHaveAttribute('aria-invalid', 'true');
    expect(hex()).toHaveAccessibleDescription('Use a hex colour of 3 or 6 digits.');
    expect(onChange).not.toHaveBeenCalled();
    await user.type(hex(), '3');
    expect(hex()).not.toHaveAttribute('aria-invalid');
    expect(onChange).toHaveBeenLastCalledWith('#112233');
  });

  it('ignores Enter while an IME is composing', () => {
    setup();
    fireEvent.change(hex(), { target: { value: '#12' } });
    fireEvent.keyDown(hex(), { key: 'Enter', isComposing: true });
    expect(hex()).not.toHaveAttribute('aria-invalid');
    fireEvent.keyDown(hex(), { key: 'Enter' });
    expect(hex()).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('ColorPicker contrast', () => {
  it('shows the WCAG ratio and an AA pass', () => {
    setup({ contrastAgainst: '#FFFFFF' });
    expect(screen.getByText('Contrast 8.94:1')).toBeInTheDocument();
    expect(screen.getByText('AA pass')).toBeInTheDocument();
  });

  it('fails a near miss and follows the minimum', () => {
    setup({ contrastAgainst: '#FFFFFF', defaultValue: '#777777' });
    expect(screen.getByText('Contrast 4.47:1')).toBeInTheDocument();
    expect(screen.getByText('AA fail')).toBeInTheDocument();
  });

  it('passes at 3:1 for large text', () => {
    setup({ contrastAgainst: '#FFFFFF', defaultValue: '#949494', contrastMinimum: 3 });
    expect(screen.getByText('AA pass')).toBeInTheDocument();
  });

  it('updates live as a swatch changes', async () => {
    const { user } = setup({ contrastAgainst: '#FFFFFF' });
    await user.click(swatch('White'));
    expect(screen.getByText('Contrast 1:1')).toBeInTheDocument();
    expect(screen.getByText('AA fail')).toBeInTheDocument();
  });
});

describe('ColorPicker states', () => {
  it('disables every control', () => {
    setup({ disabled: true });
    expect(hex()).toBeDisabled();
    expect(swatch('Teal')).toBeDisabled();
  });

  it('takes translated labels', () => {
    setup({
      labels: { hex: 'Color hex', palette: 'Colores', pass: 'AA aprobado' },
      contrastAgainst: '#FFFFFF',
    });
    expect(screen.getByRole('textbox', { name: 'Color hex' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Colores' })).toBeInTheDocument();
    expect(screen.getByText('AA aprobado')).toBeInTheDocument();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(colorPickerExamples)).toEqual([]);
  });
});
