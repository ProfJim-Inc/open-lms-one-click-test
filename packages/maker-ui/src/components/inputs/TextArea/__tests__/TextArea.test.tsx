import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { TextArea } from '../TextArea';
import { textAreaExamples } from '../TextArea.examples';

describe('TextArea', () => {
  it('labels a multi-line textbox', () => {
    renderMaker(<TextArea label="Prompt" />);
    expect(screen.getByRole('textbox', { name: 'Prompt' }).tagName).toBe('TEXTAREA');
  });

  it('marks an error and describes it before the hint', () => {
    renderMaker(<TextArea label="Prompt" hint="Plain text" error="Enter the prompt." />);
    const area = screen.getByRole('textbox');
    expect(area).toHaveAttribute('aria-invalid', 'true');
    expect(area).toHaveAccessibleDescription('Enter the prompt. Plain text');
  });

  it('counts typed characters, new lines included', async () => {
    renderMaker(<TextArea label="Notes" maxLength={50} showCounter />);
    await userEvent.type(screen.getByRole('textbox'), 'a{enter}b');
    expect(screen.getByText('3/50')).toBeInTheDocument();
  });

  it('counts a controlled value and reports changes', async () => {
    const onChange = vi.fn();
    renderMaker(
      <TextArea label="Notes" value="Hi" onChange={onChange} maxLength={9} showCounter />,
    );
    expect(screen.getByText('2/9')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), '!');
    expect(onChange).toHaveBeenCalled();
  });

  it('has no serious axe issues in its examples', async () => {
    expect(await auditExampleSet(textAreaExamples)).toEqual([]);
  });
});
