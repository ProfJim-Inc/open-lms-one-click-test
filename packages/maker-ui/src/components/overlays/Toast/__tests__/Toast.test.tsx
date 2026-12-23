import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { toastExamples } from '../Toast.examples';
import type { ToastApi, ToastProviderProps } from '../Toast.types';
import { useToast } from '../ToastContext';
import { ToastProvider } from '../ToastProvider';
import { TOAST_LONG_MS, TOAST_MS } from '../toastModel';

let api: ToastApi;

function Grab(): null {
  api = useToast();
  return null;
}

function setup(props: Partial<ToastProviderProps> = {}, reduced = false): void {
  renderMaker(
    <MotionPreference reducedMotion={reduced}>
      <ToastProvider {...props}>
        <Grab />
      </ToastProvider>
    </MotionPreference>,
  );
}

const run = (fn: () => void) => act(fn);
const advance = (ms: number) => run(() => vi.advanceTimersByTime(ms));
const polite = () => screen.getByRole('status');
const assertive = () => screen.getByRole('alert');

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Toast', () => {
  it('puts saved messages in the polite status region and errors in the assertive one', () => {
    setup();
    run(() => {
      api.success('Prompt saved.');
      api.error("Couldn't save.");
    });
    expect(polite()).toHaveAttribute('aria-live', 'polite');
    expect(within(polite()).getByText('Prompt saved.')).toBeInTheDocument();
    expect(within(assertive()).getByText("Couldn't save.")).toBeInTheDocument();
  });

  it('dismisses itself after 5 s, or 8 s for errors', () => {
    setup();
    run(() => {
      api.success('Saved');
      api.error('Failed');
    });
    advance(TOAST_MS - 1);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText('Saved')).toBeNull();
    advance(TOAST_LONG_MS - TOAST_MS);
    expect(screen.queryByText('Failed')).toBeNull();
  });

  it('keeps a toast with no duration until it is closed', () => {
    setup({ dismissLabel: 'Close message' });
    run(() => {
      api.show({ message: 'Sticky', duration: null });
    });
    advance(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Close message' }));
    expect(screen.queryByText('Sticky')).toBeNull();
  });

  it('pauses on hover and resumes with the time left', () => {
    setup();
    run(() => {
      api.success('Saved');
    });
    advance(3000);
    fireEvent.mouseEnter(polite().parentElement as HTMLElement);
    advance(20_000);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    fireEvent.mouseLeave(polite().parentElement as HTMLElement);
    advance(TOAST_MS - 3000 - 1);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('pauses while focus is inside', () => {
    setup();
    run(() => {
      api.success('Archived', { action: { label: 'Undo', onAction: () => undefined } });
    });
    run(() => screen.getByRole('button', { name: 'Undo' }).focus());
    advance(TOAST_LONG_MS * 2);
    expect(screen.getByText('Archived')).toBeInTheDocument();
    run(() => screen.getByRole('button', { name: 'Undo' }).blur());
    advance(TOAST_LONG_MS);
    expect(screen.queryByText('Archived')).toBeNull();
  });

  it('runs the action and dismisses', () => {
    const onAction = vi.fn();
    setup();
    run(() => {
      api.error('Failed', { action: { label: 'Retry', onAction } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Failed')).toBeNull();
  });

  it('caps the stack, dropping the oldest', () => {
    setup({ max: 2 });
    run(() => {
      ['One', 'Two', 'Three'].forEach((m) => api.success(m));
    });
    expect(screen.queryByText('One')).toBeNull();
    expect(within(polite()).getAllByText(/Two|Three/)).toHaveLength(2);
  });

  it('dismisses by id and places the stack', () => {
    setup({ placement: 'bottom-end', inset: 120 });
    let id = '';
    run(() => {
      id = api.success('Saved');
    });
    const stack = polite().parentElement as HTMLElement;
    expect(stack).toHaveAttribute('data-placement', 'bottom-end');
    expect(stack.style.getPropertyValue('--maker-toast-inset')).toBe('120px');
    run(() => api.dismiss(id));
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('turns the rise off under reduced motion', () => {
    setup({}, true);
    run(() => {
      api.success('Saved');
    });
    expect(screen.getByText('Saved').parentElement).toHaveAttribute('data-motion', 'reduced');
  });

  it('throws a clear error outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Grab />)).toThrow('useToast needs a <ToastProvider>');
  });

  it('has no serious axe violations with toasts showing', async () => {
    vi.useRealTimers();
    setup();
    run(() => {
      api.success('Saved', { action: { label: 'Undo', onAction: () => undefined } });
      api.error('Failed');
    });
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    vi.useRealTimers();
    expect(await auditExampleSet(toastExamples)).toEqual([]);
  });
});
