import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import type { SelectOption } from '../../shared/option.types';
import { SearchSelect } from '../SearchSelect';
import { searchSelectExamples } from '../SearchSelect.examples';

const SCHOOLS: readonly SelectOption[] = [
  { value: 'cedar', label: 'Cedar Ridge' },
  { value: 'harbor', label: 'Harbor View', description: 'District 4' },
  { value: 'lake', label: 'Lakeside', disabled: true },
  { value: 'maple', label: 'Maple Grove' },
];

const trigger = () => screen.getByRole('button', { name: /^School/ });
const search = () => screen.getByRole('combobox', { name: 'Search schools' });
const active = () => document.getElementById(search().getAttribute('aria-activedescendant') ?? '');

function setup(extra: Partial<Parameters<typeof SearchSelect>[0]> = {}) {
  const onChange = vi.fn();
  const view = renderMaker(
    <SearchSelect
      label="School"
      options={SCHOOLS}
      searchLabel="Search schools"
      onChange={onChange}
      {...extra}
    />,
  );
  return { onChange, ...view };
}

describe('SearchSelect', () => {
  it('names the trigger with its label and value', () => {
    setup({ defaultValue: 'maple' });
    expect(trigger()).toHaveAccessibleName('School Maple Grove');
    expect(trigger()).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks a set filter with the active look only when asked', () => {
    setup({ defaultValue: 'maple' });
    expect(trigger()).not.toHaveAttribute('data-active');
    cleanup();
    setup({ defaultValue: 'maple', active: true });
    expect(trigger()).toHaveAttribute('data-active', 'true');
  });

  it('opens with focus in the search field and every option listed', async () => {
    setup();
    await userEvent.click(trigger());
    expect(search()).toHaveFocus();
    expect(search()).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    expect(screen.getAllByRole('option')).toHaveLength(4);
    expect(screen.getByText('4 results')).toBeInTheDocument();
  });

  it('filters by label and description, and says when nothing matches', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(trigger());
    await user.keyboard('district');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Harbor ViewDistrict 4',
    ]);
    expect(screen.getByText('1 result')).toBeInTheDocument();
    await user.clear(search());
    await user.keyboard('zzz');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('No matches');
    expect(search()).not.toHaveAttribute('aria-activedescendant');
  });

  it('moves the highlight from the field and Enter chooses', async () => {
    const user = userEvent.setup();
    const { onChange } = setup();
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    expect(active()).toHaveTextContent('Cedar Ridge');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(active()).toHaveTextContent('Maple Grove');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('maple', SCHOOLS[3]);
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('Maple Grove');
  });

  it('chooses by mouse and ignores disabled options', async () => {
    const { onChange } = setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole('option', { name: 'Lakeside' }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('option', { name: /Harbor View/ }));
    expect(onChange).toHaveBeenCalledWith('harbor', SCHOOLS[1]);
  });

  it('Escape closes and returns focus; reopening clears the query', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(trigger());
    await user.keyboard('map{Escape}');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(trigger()).toHaveFocus();
    await user.click(trigger());
    expect(search()).toHaveValue('');
  });

  it('closes when focus leaves the panel', async () => {
    const user = userEvent.setup();
    renderMaker(
      <>
        <SearchSelect label="School" options={SCHOOLS} searchLabel="Search schools" />
        <button type="button">Next field</button>
      </>,
    );
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Next field' }));
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('has no serious axe violations open', async () => {
    setup({ defaultValue: 'harbor' });
    await userEvent.click(trigger());
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(searchSelectExamples)).toEqual([]);
  });
});

describe('SearchSelect with an IME', () => {
  it('does not choose on the Enter that ends a composition', async () => {
    const { onChange } = setup();
    await userEvent.click(trigger());
    fireEvent.keyDown(search(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(search(), { key: 'Enter', keyCode: 229 });
    expect(onChange).not.toHaveBeenCalled();
    expect(search()).toBeInTheDocument();
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('cedar', SCHOOLS[0]);
  });
});

describe('SearchSelect without a visible label', () => {
  it('names the trigger "Name: value"', () => {
    renderMaker(
      <SearchSelect aria-label="Jump to version" options={SCHOOLS} defaultValue="maple" />,
    );
    expect(
      screen.getByRole('button', { name: 'Jump to version: Maple Grove' }),
    ).toBeInTheDocument();
  });
});

describe('SearchSelect review hardening', () => {
  it('4715454689: keeps aria-activedescendant on a rendered option when the options shrink', async () => {
    const user = userEvent.setup();
    const { rerender } = setup();
    trigger().focus();
    await user.keyboard('{ArrowDown}{End}');
    expect(active()).toHaveTextContent('Maple Grove');
    rerender(
      <SearchSelect label="School" options={SCHOOLS.slice(0, 2)} searchLabel="Search schools" />,
    );
    expect(active()).not.toBeNull();
    expect(active()).toHaveTextContent('Cedar Ridge');
  });

  it('4715454690: an open panel never commits once the field turns disabled or read-only', async () => {
    const onChange = vi.fn();
    const props = { label: 'School', options: SCHOOLS, searchLabel: 'Search schools', onChange };
    const { rerender } = renderMaker(<SearchSelect {...props} />);
    await userEvent.click(trigger());
    rerender(<SearchSelect {...props} disabled />);
    fireEvent.click(screen.getByRole('option', { name: 'Cedar Ridge' }));
    rerender(<SearchSelect {...props} readOnly />);
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
