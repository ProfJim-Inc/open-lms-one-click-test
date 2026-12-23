import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Dialog } from '../../Dialog';
import { Tooltip } from '../Tooltip';
import { tooltipExamples } from '../Tooltip.examples';
import type { TooltipProps } from '../Tooltip.types';
import { TOOLTIP_GRACE_MS } from '../useTooltip';

afterEach(() => {
  vi.useRealTimers();
});

function tipped(
  props: Partial<TooltipProps> = {},
  extra: Record<string, unknown> = {},
): ReactElement {
  return (
    <Tooltip title="Upload a roster CSV" {...props}>
      <button type="button" aria-describedby="own-hint" {...extra}>
        Upload
      </button>
    </Tooltip>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Upload' });
const focus = () =>
  act(() => {
    trigger().focus();
  });
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('Tooltip', () => {
  it('shows on hover only after the Maker delay', () => {
    vi.useFakeTimers();
    renderMaker(tipped());
    fireEvent.mouseEnter(trigger());
    advance(399);
    expect(screen.queryByRole('tooltip')).toBeNull();
    advance(1);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Upload a roster CSV');
    expect(trigger()).toHaveAttribute('aria-describedby', `own-hint ${tip.id}`);
  });

  it('honours a custom delay and hides after the pointer leaves', () => {
    vi.useFakeTimers();
    renderMaker(tipped({ delay: 100 }));
    fireEvent.mouseEnter(trigger());
    advance(100);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.mouseLeave(trigger());
    advance(TOOLTIP_GRACE_MS);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger()).toHaveAttribute('aria-describedby', 'own-hint');
  });

  it('stays open while the pointer moves onto the bubble', () => {
    vi.useFakeTimers();
    renderMaker(tipped({ delay: 0 }));
    fireEvent.mouseEnter(trigger());
    advance(0);
    fireEvent.mouseLeave(trigger());
    fireEvent.mouseEnter(screen.getByRole('tooltip'));
    advance(TOOLTIP_GRACE_MS * 3);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('shows at once on keyboard focus and hides on blur', async () => {
    const user = userEvent.setup();
    renderMaker(tipped());
    await user.tab();
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    await user.tab();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('hides on Escape', async () => {
    const user = userEvent.setup();
    renderMaker(tipped());
    await user.tab();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('inside a dialog, Escape hides the tooltip before the dialog closes', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderMaker(
      <MotionPreference reducedMotion>
        <Dialog open title="School" onClose={onClose}>
          {tipped()}
        </Dialog>
      </MotionPreference>,
    );
    focus();
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the child's own handlers", async () => {
    const onFocus = vi.fn();
    const onMouseEnter = vi.fn();
    renderMaker(tipped({}, { onFocus, onMouseEnter }));
    fireEvent.mouseEnter(trigger());
    focus();
    expect(onMouseEnter).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('turns its fade off under reduced motion', () => {
    renderMaker(<MotionPreference reducedMotion>{tipped()}</MotionPreference>);
    focus();
    expect(screen.getByRole('tooltip')).toHaveAttribute('data-motion', 'reduced');
  });

  it('renders only the child when disabled', () => {
    renderMaker(tipped({ disabled: true }));
    focus();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('has no serious axe violations while open', async () => {
    renderMaker(
      <div>
        {tipped()}
        <p id="own-hint">Max 5 MB.</p>
      </div>,
    );
    focus();
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(tooltipExamples)).toEqual([]);
  });
});
