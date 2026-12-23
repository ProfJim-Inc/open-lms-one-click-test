import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { computedColour } from '../../../../test/colour';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme/tokens';
import { TextField } from '../TextField';
import { textFieldExamples } from '../TextField.examples';

const frameOf = (input: HTMLElement): HTMLElement =>
  input.closest('[data-field-frame]') as HTMLElement;

describe('TextField', () => {
  it('labels the input', () => {
    renderMaker(<TextField label="School name" />);
    expect(screen.getByRole('textbox', { name: 'School name' })).toBeInTheDocument();
  });

  it('describes the input with its hint', () => {
    renderMaker(<TextField label="Email" hint="We send the code here" />);
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription('We send the code here');
  });

  it('marks an error with aria-invalid, an icon and a description', () => {
    renderMaker(<TextField label="Email" hint="Work email" error="Enter a valid email" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email Work email');
    expect(document.getElementById(`${input.id}-error`)?.querySelector('svg')).not.toBeNull();
    expect(frameOf(input)).toHaveAttribute('data-invalid', 'true');
  });

  it('counts characters against maxLength', async () => {
    renderMaker(<TextField label="Name" maxLength={20} showCounter />);
    expect(screen.getByText('0/20')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), 'Ana');
    expect(screen.getByText('3/20')).toBeInTheDocument();
  });

  it('counts a controlled value', () => {
    renderMaker(
      <TextField label="Name" value="Lee" onChange={vi.fn()} maxLength={10} showCounter />,
    );
    expect(screen.getByText('3/10')).toBeInTheDocument();
  });

  it('renders prefix and suffix around the input', () => {
    renderMaker(<TextField label="Domain" prefix="https://" suffix=".edu" />);
    const frame = frameOf(screen.getByRole('textbox'));
    expect(frame).toHaveTextContent('https://');
    expect(frame).toHaveTextContent('.edu');
  });

  it.each([
    ['sm', makerTokens.controlHeight.md],
    ['md', makerTokens.controlHeight.input],
    ['lg', makerTokens.controlHeight.lg],
  ] as const)('sizes %s to %ipx', (size, px) => {
    renderMaker(<TextField label="Name" size={size} />);
    expect(frameOf(screen.getByRole('textbox'))).toHaveStyle({ height: `${px}px` });
  });

  it('supports disabled and read-only', () => {
    renderMaker(
      <>
        <TextField label="Off" disabled />
        <TextField label="Fixed" readOnly defaultValue="Locked" />
      </>,
    );
    const off = screen.getByRole('textbox', { name: 'Off' });
    const fixed = screen.getByRole('textbox', { name: 'Fixed' });
    expect(off).toBeDisabled();
    expect(frameOf(off)).toHaveAttribute('data-disabled', 'true');
    expect(fixed).toHaveAttribute('readonly');
    expect(frameOf(fixed)).toHaveAttribute('data-readonly', 'true');
  });

  it('gives read-only its own look, apart from editable and disabled', () => {
    renderMaker(
      <>
        <TextField label="Edit" />
        <TextField label="Fixed" readOnly defaultValue="org_1" />
        <TextField label="Off" disabled />
      </>,
    );
    const fill = (name: string): string =>
      getComputedStyle(frameOf(screen.getByRole('textbox', { name }))).backgroundColor;
    expect(fill('Fixed')).toBe(computedColour(makerTokens.surface.inset));
    expect(fill('Fixed')).not.toBe(fill('Edit'));
    expect(fill('Fixed')).not.toBe(fill('Off'));
    expect(getComputedStyle(frameOf(screen.getByRole('textbox', { name: 'Fixed' }))).cursor).toBe(
      'default',
    );
  });

  it('passes change events and an id through', async () => {
    const onChange = vi.fn();
    renderMaker(<TextField id="school" label="School" onChange={onChange} />);
    await userEvent.type(screen.getByRole('textbox'), 'x');
    expect(onChange).toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveAttribute('id', 'school');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(textFieldExamples)).toEqual([]);
  });
});
