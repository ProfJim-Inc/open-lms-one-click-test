import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { CategoryField } from '../CategoryField';

const sent = vi.fn();
const chosen = vi.fn();

function Form({ start = '', error }: { start?: string; error?: string }): JSX.Element {
  const [value, setValue] = useState(start);
  chosen(value);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        sent();
      }}
    >
      <CategoryField
        value={value}
        error={error}
        categories={['Compliance', 'Sales']}
        disabled={false}
        onChange={setValue}
      />
      <button type="submit">Next</button>
    </form>
  );
}

const chip = (name: string) => screen.getByRole('button', { name });
const pressed = () =>
  screen
    .queryAllByRole('button', { pressed: true })
    .map((button) => button.textContent)
    .join();
const typeNew = async (text: string) => {
  await userEvent.click(chip('+ New category'));
  await userEvent.type(screen.getByRole('textbox', { name: 'New category' }), text);
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the category of a course', () => {
  it('is one of those in use, and comes off when pressed again', async () => {
    renderInTheme(<Form />);
    expect(screen.getByRole('group', { name: 'Category' })).toBeTruthy();
    expect(pressed()).toBe('');
    await userEvent.click(chip('Sales'));
    expect(pressed()).toBe('Sales');
    await userEvent.click(chip('Compliance'));
    expect(pressed()).toBe('Compliance');
    await userEvent.click(chip('Compliance'));
    expect(pressed()).toBe('');
    expect(sent).not.toHaveBeenCalled();
  });

  it('can be a new one: Enter adds it without sending the form, and focus stays on it', async () => {
    renderInTheme(<Form />);
    await typeNew('  Onboarding {Enter}');
    expect(pressed()).toBe('Onboarding');
    expect(document.activeElement).toBe(chip('Onboarding'));
    expect(sent).not.toHaveBeenCalled();
  });

  it('keeps the spelling in use', async () => {
    renderInTheme(<Form />);
    await typeNew('sales');
    await userEvent.click(chip('Add'));
    expect(pressed()).toBe('Sales');
    expect(screen.queryByRole('button', { name: 'sales' })).toBeNull();
  });

  it('is not lost when people move on without pressing Add', async () => {
    renderInTheme(<Form />);
    await typeNew('Product');
    await userEvent.click(chip('Next'));
    expect(sent).toHaveBeenCalledOnce();
    expect(chosen).toHaveBeenLastCalledWith('Product');
  });

  it('goes back to what it was on Escape', async () => {
    renderInTheme(<Form start="Sales" />);
    await typeNew('Prod{Escape}');
    expect(pressed()).toBe('Sales');
    expect(document.activeElement).toBe(chip('Sales'));
  });

  it('shows the course own category when no other course has it', () => {
    renderInTheme(<Form start="Field work" />);
    expect(pressed()).toBe('Field work');
  });

  it('says what is wrong with it, where focus can go', () => {
    renderInTheme(<Form start="Sales" error="Keep it on one line." />);
    expect(document.getElementById('course-category')?.textContent).toBe('Keep it on one line.');
  });
});
