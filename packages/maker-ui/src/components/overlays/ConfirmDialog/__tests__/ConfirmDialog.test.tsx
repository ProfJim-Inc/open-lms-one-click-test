import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { ConfirmDialog } from '../ConfirmDialog';
import { confirmDialogExamples } from '../ConfirmDialog.examples';
import type { ConfirmDialogProps } from '../ConfirmDialog.types';

function confirm(props: Partial<ConfirmDialogProps> = {}): ReactElement {
  return (
    <MotionPreference reducedMotion>
      <ConfirmDialog
        open
        title="Archive Riverside Middle?"
        message="Learners lose access until you restore it."
        confirmLabel="Archive school"
        onClose={() => undefined}
        onConfirm={() => undefined}
        {...props}
      />
    </MotionPreference>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

describe('ConfirmDialog', () => {
  it('is an alertdialog named by its title and described by its message', () => {
    renderMaker(confirm());
    const dialog = screen.getByRole('alertdialog', { name: 'Archive Riverside Middle?' });
    expect(dialog).toHaveAccessibleDescription('Learners lose access until you restore it.');
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('is a sheet on a phone, and takes the whole screen when there is something to fill in', () => {
    const phone = () => screen.getByRole('alertdialog').parentElement?.dataset.phone;
    const { unmount } = renderMaker(confirm());
    expect(phone()).toBe('sheet');
    unmount();
    const filled = renderMaker(confirm({ children: <input aria-label="Type the name" /> }));
    expect(phone()).toBe('full');
    filled.unmount();
    renderMaker(confirm({ phone: 'sheet', children: <p>It is still in use.</p> }));
    expect(phone()).toBe('sheet');
  });

  it('starts on Cancel for danger and on confirm otherwise', () => {
    const { unmount } = renderMaker(confirm({ tone: 'danger' }));
    expect(button('Cancel')).toHaveFocus();
    expect(button('Archive school')).toHaveAttribute('data-variant', 'danger');
    unmount();
    renderMaker(confirm());
    expect(button('Archive school')).toHaveFocus();
    expect(button('Archive school')).toHaveAttribute('data-variant', 'primary');
  });

  it('confirms and cancels', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    renderMaker(confirm({ onConfirm, onClose, cancelLabel: 'Keep it' }));
    await userEvent.click(button('Archive school'));
    await userEvent.click(button('Keep it'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and the scrim', async () => {
    const onClose = vi.fn();
    renderMaker(confirm({ onClose }));
    await userEvent.keyboard('{Escape}');
    fireEvent.click(document.querySelector('[data-overlay-scrim]') as Element);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('blocks every way out while loading', async () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    renderMaker(confirm({ onClose, onConfirm, loading: true, tone: 'danger' }));
    expect(button('Archive school')).toHaveAttribute('aria-busy', 'true');
    expect(button('Cancel')).toBeDisabled();
    await userEvent.click(button('Archive school'));
    await userEvent.keyboard('{Escape}');
    fireEvent.click(document.querySelector('[data-overlay-scrim]') as Element);
    expect(onClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('has no serious axe violations while open', async () => {
    renderMaker(confirm({ tone: 'danger' }));
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(confirmDialogExamples)).toEqual([]);
  });
});
