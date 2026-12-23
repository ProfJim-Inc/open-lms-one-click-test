import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import type { JSX, RefObject } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusTrap } from '../useFocusTrap';

interface TrapProps {
  active?: boolean;
  trap?: boolean;
  when?: () => boolean;
  pickLast?: boolean;
  withField?: boolean;
}

function Trap({ active = true, trap, when, pickLast, withField }: TrapProps): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  const initialFocus: RefObject<HTMLElement | null> | undefined = pickLast ? last : undefined;
  useFocusTrap({ root, active, trap, when, initialFocus });
  return (
    <>
      <button type="button">Outside before</button>
      <div ref={root} tabIndex={-1} data-testid="root">
        <button type="button">First</button>
        {withField ? <input aria-label="Name" /> : null}
        <button type="button" ref={last}>
          Last
        </button>
      </div>
      <button type="button">Outside after</button>
    </>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

describe('useFocusTrap', () => {
  it('focuses the root when there is no field and no chosen element', () => {
    render(<Trap />);
    expect(screen.getByTestId('root')).toHaveFocus();
  });

  it('focuses the first field, or the chosen element', () => {
    const { unmount } = render(<Trap withField />);
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    unmount();
    render(<Trap withField pickLast />);
    expect(button('Last')).toHaveFocus();
  });

  it('wraps Tab and Shift+Tab inside the root', async () => {
    const user = userEvent.setup();
    render(<Trap pickLast />);
    await user.tab();
    expect(button('First')).toHaveFocus();
    await user.tab({ shift: true });
    expect(button('Last')).toHaveFocus();
  });

  it('pulls focus back when it lands outside', () => {
    render(<Trap />);
    button('Outside after').focus();
    expect(screen.getByTestId('root')).toHaveFocus();
  });

  it('does not trap when not the top layer or when trap is off', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Trap pickLast when={() => false} />);
    await user.tab();
    expect(button('Outside after')).toHaveFocus();
    unmount();
    render(<Trap pickLast trap={false} />);
    expect(button('Last')).toHaveFocus();
    await user.tab();
    expect(button('Outside after')).toHaveFocus();
  });

  it('moves initial focus without scrolling the page', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(<Trap />);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('does nothing while inactive', () => {
    render(<Trap active={false} />);
    expect(document.body).toHaveFocus();
  });
});
