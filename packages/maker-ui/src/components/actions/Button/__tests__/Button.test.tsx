import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computedColour } from '../../../../test/colour';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme/tokens';
import { Button } from '../Button';
import { buttonExamples } from '../Button.examples';
import { ArrowRightIcon, PlusIcon } from '../../../../icons';

const hex = computedColour;

afterEach(() => vi.restoreAllMocks());

describe('Button', () => {
  it('renders its label as a type="button" by default', () => {
    renderMaker(<Button>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
  });

  it.each([
    ['primary', makerTokens.surface.action],
    ['secondary', makerTokens.surface.actionSecondary],
    ['tertiary', null],
    ['danger', makerTokens.status.error.solid],
  ] as const)('paints the %s variant from tokens', (variant, fill) => {
    renderMaker(<Button variant={variant}>Go</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('data-variant', variant);
    if (fill) {
      expect(getComputedStyle(button).backgroundColor).toBe(hex(fill));
    }
  });

  it.each([
    ['sm', makerTokens.controlHeight.sm],
    ['md', makerTokens.controlHeight.md],
    ['lg', makerTokens.controlHeight.lg],
  ] as const)('sizes %s to %ipx high', (size, height) => {
    renderMaker(<Button size={size}>Go</Button>);
    expect(screen.getByRole('button')).toHaveStyle({ height: `${height}px` });
  });

  it('renders start and end icons around the label', () => {
    renderMaker(
      <Button startIcon={<PlusIcon />} endIcon={<ArrowRightIcon />}>
        Add
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Add' });
    expect(button.querySelector('[data-icon="plus"]')).not.toBeNull();
    expect(button.querySelector('[data-icon="arrowRight"]')).not.toBeNull();
  });

  it('stretches when fullWidth', () => {
    renderMaker(<Button fullWidth>Continue</Button>);
    expect(screen.getByRole('button')).toHaveStyle({ width: '100%' });
  });

  it.each([
    [
      'tertiary',
      'start',
      'margin-inline-start',
      makerTokens.space.sm - 2 + makerTokens.borderWidth.default,
    ],
    ['secondary', 'end', 'margin-inline-end', makerTokens.controlPaddingX.md],
  ] as const)(
    'a %s button with edge %s pulls its padding outside',
    (variant, edge, side, inset) => {
      renderMaker(
        <Button variant={variant} edge={edge}>
          View prompt
        </Button>,
      );
      expect(getComputedStyle(screen.getByRole('button')).getPropertyValue(side)).toBe(
        `-${inset}px`,
      );
    },
  );

  it('keeps its margins without an edge', () => {
    renderMaker(<Button variant="tertiary">View all</Button>);
    expect(
      getComputedStyle(screen.getByRole('button')).getPropertyValue('margin-inline-start'),
    ).toBe('');
  });

  it('calls onClick from mouse and keyboard', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderMaker(<Button onClick={onClick}>Send</Button>);
    await user.click(screen.getByRole('button'));
    await user.tab();
    await user.tab({ shift: true });
    expect(screen.getByRole('button')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('ignores clicks and paints the disabled fill when disabled', async () => {
    const onClick = vi.fn();
    renderMaker(
      <Button disabled onClick={onClick}>
        Send
      </Button>,
    );
    const button = screen.getByRole('button');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(getComputedStyle(button).backgroundColor).toBe(hex(makerTokens.surface.disabled));
  });

  describe('aria-disabled', () => {
    const styleOf = (name: string) => getComputedStyle(screen.getByRole('button', { name }));

    it.each(['primary', 'secondary', 'tertiary', 'danger'] as const)(
      'paints a %s button as if it were disabled, and leaves it focusable',
      async (variant) => {
        renderMaker(
          <>
            <Button variant={variant} aria-disabled>
              Clear
            </Button>
            <Button variant={variant} disabled>
              Off
            </Button>
          </>,
        );
        const [clear, off] = [styleOf('Clear'), styleOf('Off')];
        expect(clear.color).toBe(hex(makerTokens.text.disabled));
        expect(clear.color).toBe(off.color);
        expect(clear.backgroundColor).toBe(off.backgroundColor);
        expect(clear.cursor).toBe('default');
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'Clear' })).toHaveFocus();
      },
    );

    it('keeps the paint of a loading button, and of one that is not off', () => {
      renderMaker(
        <>
          <Button loading aria-disabled>
            Next
          </Button>
          <Button aria-disabled={false}>Previous</Button>
        </>,
      );
      expect(styleOf('Next').backgroundColor).toBe(hex(makerTokens.surface.action));
      expect(styleOf('Previous').backgroundColor).toBe(hex(makerTokens.surface.action));
    });
  });

  describe('loading', () => {
    it('is busy, keeps the label and swaps the start icon for a spinner', () => {
      renderMaker(
        <Button loading startIcon={<PlusIcon />}>
          Saving
        </Button>,
      );
      const button = screen.getByRole('button', { name: 'Saving' });
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(button.querySelector('[data-icon="plus"]')).toBeNull();
      expect(button.querySelector('[data-spinner-ring]')).not.toBeNull();
    });

    it('ignores clicks but stays focusable', async () => {
      const onClick = vi.fn();
      renderMaker(
        <Button loading onClick={onClick}>
          Saving
        </Button>,
      );
      const button = screen.getByRole('button');
      await userEvent.click(button);
      await userEvent.keyboard('{Enter}');
      expect(onClick).not.toHaveBeenCalled();
      expect(button).not.toBeDisabled();
    });

    it('keeps at least the width it had before loading', () => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 132,
      } as DOMRect);
      const { rerender } = renderMaker(<Button>Save changes</Button>);
      rerender(<Button loading>Save changes</Button>);
      expect(screen.getByRole('button').style.minWidth).toBe('132px');
      rerender(<Button>Save changes</Button>);
      expect(screen.getByRole('button').style.minWidth).toBe('');
    });

    it('keeps the idle width it grew to without a render, as when a web font arrives', () => {
      const resized: Array<() => void> = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
      const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
      measure.mockReturnValue({ width: 150 } as DOMRect);
      const button = (loading: boolean) => (
        <Button loading={loading} busyLabel="Creating">
          Create organisation
        </Button>
      );
      const { rerender } = renderMaker(button(false));
      measure.mockReturnValue({ width: 161 } as DOMRect);
      resized.forEach((callback) => callback());
      rerender(button(true));
      expect(screen.getByRole('button').style.minWidth).toBe('161px');
      vi.unstubAllGlobals();
    });

    it('never fixes its width while loading, so a long busy label is shown whole', () => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 96,
      } as DOMRect);
      const button = (loading: boolean) => (
        <Button loading={loading} busyLabel="Making">
          Make path
        </Button>
      );
      const { rerender } = renderMaker(button(false));
      rerender(button(true));
      const busy = screen.getByRole('button', { name: 'Making' });
      expect(busy.style.width).toBe('');
    });

    it('shows the busy label inside the idle width, then the label again', () => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 180,
      } as DOMRect);
      const button = (loading: boolean) => (
        <Button loading={loading} busyLabel="Creating…">
          Create organisation
        </Button>
      );
      const { rerender } = renderMaker(button(false));
      rerender(button(true));
      const busy = screen.getByRole('button', { name: 'Creating…' });
      expect(busy.style.minWidth).toBe('180px');
      expect(busy).toHaveAttribute('aria-busy', 'true');
      rerender(button(false));
      expect(screen.getByRole('button', { name: 'Create organisation' }).style.minWidth).toBe('');
    });
  });

  it('forwards its ref and extra attributes', () => {
    const ref = createRef<HTMLButtonElement>();
    renderMaker(
      <Button ref={ref} type="submit" data-testid="go">
        Go
      </Button>,
    );
    expect(ref.current).toBe(screen.getByTestId('go'));
    expect(ref.current).toHaveAttribute('type', 'submit');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(buttonExamples)).toEqual([]);
  });
});
