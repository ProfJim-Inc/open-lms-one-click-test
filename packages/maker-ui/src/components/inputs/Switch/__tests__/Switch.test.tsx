import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Switch } from '../Switch';
import { switchExamples } from '../Switch.examples';

function Controlled(): JSX.Element {
  const [on, setOn] = useState(false);
  return <Switch label="Weekly digest" checked={on} onChange={setOn} />;
}

describe('Switch', () => {
  it('is a labelled switch, off by default', () => {
    renderMaker(<Switch label="Weekly digest" />);
    const control = screen.getByRole('switch', { name: 'Weekly digest' });
    expect(control).toHaveAttribute('aria-checked', 'false');
  });

  it('toggles on click and on the label', async () => {
    const onChange = vi.fn();
    renderMaker(<Switch label="Weekly digest" onChange={onChange} />);
    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByText('Weekly digest'));
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  it('toggles with Space and Enter', async () => {
    renderMaker(<Controlled />);
    await userEvent.tab();
    expect(screen.getByRole('switch')).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  });

  it('describes itself with its description', () => {
    renderMaker(<Switch label="Digest" description="Sent on Mondays" defaultChecked />);
    const control = screen.getByRole('switch');
    expect(control).toHaveAccessibleDescription('Sent on Mondays');
    expect(control).toHaveAttribute('aria-checked', 'true');
  });

  it('does not toggle when disabled', async () => {
    const onChange = vi.fn();
    renderMaker(<Switch label="Hindi" disabled onChange={onChange} />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).toBeDisabled();
  });

  it('accepts an aria-label without a visible label', () => {
    renderMaker(<Switch aria-label="English" defaultChecked />);
    expect(screen.getByRole('switch', { name: 'English' })).toBeInTheDocument();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(switchExamples)).toEqual([]);
  });
});
