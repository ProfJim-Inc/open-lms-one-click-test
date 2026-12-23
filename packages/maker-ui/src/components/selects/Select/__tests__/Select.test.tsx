import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import type { SelectOption } from '../../shared/option.types';
import { TYPEAHEAD_RESET_MS } from '../../../internal';
import { Select } from '../Select';
import { selectExamples } from '../Select.examples';

const GRADES: readonly SelectOption[] = [
  { value: 'g6', label: 'Grade 6' },
  { value: 'g7', label: 'Grade 7', disabled: true },
  { value: 'g8', label: 'Grade 8' },
  { value: 'k', label: 'Kindergarten', description: 'Ages 5–6' },
];

const combo = () => screen.getByRole('combobox', { name: 'Grade' });
const activeOption = () =>
  document.getElementById(combo().getAttribute('aria-activedescendant') ?? '');

describe('Select', () => {
  it('is a labelled combobox showing the placeholder, closed', () => {
    renderMaker(<Select label="Grade" options={GRADES} placeholder="Pick a grade" />);
    expect(combo()).toHaveAttribute('aria-expanded', 'false');
    expect(combo()).toHaveAttribute('aria-haspopup', 'listbox');
    expect(combo()).toHaveTextContent('Pick a grade');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.querySelector('select')).toBeNull();
  });

  it('marks a set list filter with the active look only when asked', () => {
    const { rerender } = renderMaker(<Select label="Grade" options={GRADES} value="g6" />);
    expect(combo()).not.toHaveAttribute('data-active');
    rerender(<Select label="Grade" options={GRADES} value="g6" active />);
    expect(combo()).toHaveAttribute('data-active', 'true');
  });

  // scrollIntoView also scrolls the page, and on open the popover is not placed yet: the page jumped.
  it('opens without scrolling the page', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderMaker(<Select label="Grade" options={GRADES} value="g8" />);
    await userEvent.click(combo());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('opens a Maker listbox by mouse and chooses an option', async () => {
    const onChange = vi.fn();
    renderMaker(<Select label="Grade" options={GRADES} onChange={onChange} />);
    await userEvent.click(combo());
    const list = screen.getByRole('listbox', { name: 'Grade' });
    expect(combo()).toHaveAttribute('aria-controls', list.id);
    expect(screen.getByRole('option', { name: 'Grade 7' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await userEvent.click(screen.getByRole('option', { name: 'Grade 7' }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('option', { name: 'Grade 8' }));
    expect(onChange).toHaveBeenCalledWith('g8', GRADES[2]);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(combo()).toHaveTextContent('Grade 8');
    expect(combo()).toHaveFocus();
  });

  it('shows an option picture before its text, hidden from assistive tech', async () => {
    const options: SelectOption[] = [
      { value: 'tia', label: 'Tia', description: 'tia_whisper', image: 'https://a.test/tia.webp' },
      { value: 'tim', label: 'Tim' },
    ];
    renderMaker(<Select label="Grade" options={options} />);
    await userEvent.click(combo());
    const tia = screen.getByRole('option', { name: /Tia/ });
    expect(tia.querySelector('img')).toHaveAttribute('src', 'https://a.test/tia.webp');
    expect(tia.querySelector('img')?.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('option', { name: 'Tim' }).querySelector('img')).toBeNull();
  });

  it('moves with arrows, Home and End, skipping disabled, and Enter chooses', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderMaker(<Select label="Grade" options={GRADES} onChange={onChange} />);
    combo().focus();
    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toHaveTextContent('Grade 6');
    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toHaveTextContent('Grade 8');
    await user.keyboard('{End}');
    expect(activeOption()).toHaveTextContent('Kindergarten');
    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toHaveTextContent('Kindergarten');
    await user.keyboard('{Home}{Enter}');
    expect(onChange).toHaveBeenCalledWith('g6', GRADES[0]);
    expect(combo()).toHaveFocus();
  });

  it('opens on the selected option and Space chooses', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderMaker(<Select label="Grade" options={GRADES} value="g8" onChange={onChange} />);
    combo().focus();
    await user.keyboard(' ');
    expect(screen.getByRole('option', { name: 'Grade 8' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(activeOption()).toHaveTextContent('Grade 8');
    await user.keyboard('{ArrowUp} ');
    expect(onChange).toHaveBeenCalledWith('g6', GRADES[0]);
    expect(combo()).toHaveTextContent('Grade 8');
  });

  it('typeahead jumps by label, gathers keys, and resets after a pause', async () => {
    const user = userEvent.setup();
    renderMaker(<Select label="Grade" options={GRADES} />);
    combo().focus();
    await user.keyboard('k');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(activeOption()).toHaveTextContent('Kindergarten');
    await user.keyboard('x');
    expect(activeOption()).toHaveTextContent('Kindergarten');
    await new Promise((done) => setTimeout(done, TYPEAHEAD_RESET_MS + 50));
    await user.keyboard('g');
    expect(activeOption()).toHaveTextContent('Grade 6');
  });

  it('Escape closes without choosing and keeps a parent dialog open', async () => {
    const user = userEvent.setup();
    const onParentKey = vi.fn();
    renderMaker(
      <div onKeyDown={(e) => onParentKey(e.key)}>
        <Select label="Grade" options={GRADES} defaultValue="g6" />
      </div>,
    );
    combo().focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(combo()).toHaveTextContent('Grade 6');
    expect(onParentKey).not.toHaveBeenCalledWith('Escape');
  });

  it('closes on an outside press and on Tab', async () => {
    const user = userEvent.setup();
    renderMaker(
      <>
        <Select label="Grade" options={GRADES} />
        <button type="button">Elsewhere</button>
      </>,
    );
    await user.click(combo());
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    combo().focus();
    await user.keyboard('{ArrowDown}');
    await user.tab();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('wires hint and error, and marks the field invalid', () => {
    renderMaker(<Select label="Grade" options={GRADES} hint="Used for reports" error="Pick one" />);
    expect(combo()).toHaveAccessibleDescription('Pick one Used for reports');
    expect(combo()).toHaveAttribute('aria-invalid', 'true');
    expect(combo()).toHaveAttribute('data-invalid', 'true');
  });

  it('never opens when read-only or disabled', async () => {
    const { rerender } = renderMaker(
      <Select label="Grade" options={GRADES} readOnly defaultValue="g6" />,
    );
    await userEvent.click(combo());
    combo().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(combo()).toHaveAttribute('aria-readonly', 'true');
    rerender(<Select label="Grade" options={GRADES} disabled />);
    expect(combo()).toBeDisabled();
  });

  it('submits through a hidden input and reports open changes', async () => {
    const onOpenChange = vi.fn();
    const { container } = renderMaker(
      <Select
        label="Grade"
        options={GRADES}
        name="grade"
        defaultValue="g8"
        onOpenChange={onOpenChange}
      />,
    );
    expect(container.querySelector('input[name="grade"]')).toHaveValue('g8');
    await userEvent.click(combo());
    await userEvent.click(combo());
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it('uses aria-label without a visible label', () => {
    renderMaker(<Select aria-label="Rows per page" options={GRADES} size="xs" />);
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeInTheDocument();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(selectExamples)).toEqual([]);
  });
});

describe('Select open', () => {
  it('has no serious axe violations with the listbox open', async () => {
    renderMaker(<Select label="Grade" options={GRADES} defaultValue="g8" />);
    await userEvent.click(combo());
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });
});

describe('Select with an IME', () => {
  it('ignores keys while composing', async () => {
    const onChange = vi.fn();
    renderMaker(<Select label="Grade" options={GRADES} onChange={onChange} />);
    await userEvent.click(combo());
    fireEvent.keyDown(combo(), { key: 'ArrowDown', isComposing: true });
    fireEvent.keyDown(combo(), { key: 'Enter', isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(activeOption()).toHaveTextContent('Grade 6');
  });
});

describe('Select review hardening', () => {
  it('4715454701: reconciles the highlight when the options shrink while open', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = renderMaker(<Select label="Grade" options={GRADES} onChange={onChange} />);
    combo().focus();
    await user.keyboard('{ArrowDown}{End}');
    expect(activeOption()).toHaveTextContent('Kindergarten');
    rerender(<Select label="Grade" options={GRADES.slice(0, 1)} onChange={onChange} />);
    expect(activeOption()).not.toBeNull();
    expect(activeOption()).toHaveTextContent('Grade 6');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('g6', GRADES[0]);
  });

  it('4715454693: an open list never commits once the field turns read-only or disabled', async () => {
    const onChange = vi.fn();
    const { rerender } = renderMaker(<Select label="Grade" options={GRADES} onChange={onChange} />);
    await userEvent.click(combo());
    rerender(<Select label="Grade" options={GRADES} onChange={onChange} readOnly />);
    await userEvent.click(screen.getByRole('option', { name: 'Grade 8' }));
    rerender(<Select label="Grade" options={GRADES} onChange={onChange} disabled />);
    fireEvent.click(screen.getByRole('option', { name: 'Grade 6' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('4715454703: a letter on a closed, unselected select can land on the first option', async () => {
    const fruit = [
      { value: 'apple', label: 'Apple' },
      { value: 'apricot', label: 'Apricot' },
      { value: 'banana', label: 'Banana' },
    ];
    const user = userEvent.setup();
    renderMaker(<Select label="Grade" options={fruit} />);
    combo().focus();
    await user.keyboard('a');
    expect(activeOption()).toHaveTextContent('Apple');
  });

  it('4715454706: Space inside a typeahead query never clicks the trigger shut', async () => {
    const user = userEvent.setup();
    renderMaker(<Select label="Grade" options={GRADES} />);
    combo().focus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('g');
    const space = fireEvent.keyDown(combo(), { key: ' ' });
    expect(space).toBe(false);
    await user.keyboard(' ');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('4715454724: pressing the same letter again cycles to the next match', async () => {
    const user = userEvent.setup();
    renderMaker(<Select label="Grade" options={GRADES} />);
    combo().focus();
    await user.keyboard('g');
    expect(activeOption()).toHaveTextContent('Grade 6');
    await user.keyboard('g');
    expect(activeOption()).toHaveTextContent('Grade 8');
    await user.keyboard('g');
    expect(activeOption()).toHaveTextContent('Grade 6');
  });

  it('4715454716: a disabled select leaves its value out of form posts', () => {
    const { container, rerender } = renderMaker(
      <form>
        <Select label="Grade" options={GRADES} name="grade" defaultValue="g8" disabled />
      </form>,
    );
    const form = container.querySelector('form') as HTMLFormElement;
    expect(new FormData(form).has('grade')).toBe(false);
    rerender(
      <form>
        <Select label="Grade" options={GRADES} name="grade" defaultValue="g8" readOnly />
      </form>,
    );
    expect(new FormData(form).get('grade')).toBe('g8');
  });

  it('4715454720: caps the popover to the room beside a trigger in a short viewport', async () => {
    const rect = {
      top: 280,
      bottom: 324,
      left: 0,
      right: 200,
      width: 200,
      height: 44,
      x: 0,
      y: 280,
    };
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ ...rect, toJSON: () => rect } as DOMRect);
    const height = window.innerHeight;
    window.innerHeight = 600;
    renderMaker(<Select label="Grade" options={GRADES} />);
    await userEvent.click(combo());
    const paper = screen.getByRole('listbox').parentElement as HTMLElement;
    expect(paper.style.maxHeight).toBe('266px');
    window.innerHeight = height;
    spy.mockRestore();
  });
});
