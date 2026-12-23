import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Button } from '../../../actions/Button';
import { Dialog } from '../Dialog';
import { dialogExamples } from '../Dialog.examples';
import type { DialogProps } from '../Dialog.types';

type Harness = Partial<DialogProps> & { withField?: boolean; pickSave?: boolean };

function Harnessed({ withField, pickSave, onClose, ...rest }: Harness): JSX.Element {
  const [open, setOpen] = useState(false);
  const save = useRef<HTMLButtonElement>(null);
  return (
    <MotionPreference reducedMotion>
      <Button onClick={() => setOpen(true)}>Rename</Button>
      <Dialog
        title="Rename school"
        description="Learners see the new name."
        {...rest}
        open={open}
        initialFocus={pickSave ? save : undefined}
        onClose={(reason) => {
          onClose?.(reason);
          setOpen(false);
        }}
        actions={
          <>
            <Button variant="secondary">Cancel</Button>
            <Button ref={save}>Save</Button>
          </>
        }
      >
        {withField ? <input aria-label="School name" /> : <p>Body copy</p>}
      </Dialog>
    </MotionPreference>
  );
}

async function openDialog(props: Harness = {}) {
  const user = userEvent.setup();
  renderMaker(<Harnessed {...props} />);
  await user.click(screen.getByRole('button', { name: 'Rename' }));
  return user;
}

const scrim = (): Element => document.querySelector('[data-overlay-scrim]') as Element;

describe('Dialog', () => {
  it('is a modal dialog named by its title and described by its description', async () => {
    await openDialog();
    const dialog = screen.getByRole('dialog', { name: 'Rename school' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Learners see the new name.');
    expect(dialog).toHaveAttribute('data-size', 'md');
  });

  it('takes the whole phone screen unless told to be a sheet', async () => {
    await openDialog();
    expect(screen.getByRole('dialog').parentElement).toHaveAttribute('data-phone', 'full');
  });

  it('can be a sheet on a phone', async () => {
    await openDialog({ phone: 'sheet' });
    expect(screen.getByRole('dialog').parentElement).toHaveAttribute('data-phone', 'sheet');
  });

  it('focuses the first field', async () => {
    await openDialog({ withField: true });
    expect(screen.getByRole('textbox', { name: 'School name' })).toHaveFocus();
  });

  it('focuses a chosen element over the first field', async () => {
    await openDialog({ withField: true, pickSave: true });
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('traps Tab inside the dialog', async () => {
    const user = await openDialog({ pickSave: true });
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const onClose = vi.fn();
    const user = await openDialog({ onClose });
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledWith('escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Rename' })).toHaveFocus();
  });

  it('closes from the scrim and the close button', async () => {
    const onClose = vi.fn();
    const user = await openDialog({ onClose });
    fireEvent.click(scrim());
    expect(onClose).toHaveBeenLastCalledWith('scrim');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenLastCalledWith('close');
  });

  it('ignores Escape, the scrim and the close button while busy', async () => {
    const onClose = vi.fn();
    const user = await openDialog({ onClose, busy: true });
    await user.keyboard('{Escape}');
    fireEvent.click(scrim());
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-busy', 'true');
  });

  it('locks page scroll while open', async () => {
    const user = await openDialog();
    expect(document.body.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(document.body.style.overflow).toBe('');
  });

  it('plays an exit animation before unmounting when motion is allowed', async () => {
    const { rerender } = renderMaker(<Dialog open title="T" onClose={() => undefined} />);
    rerender(<Dialog open={false} title="T" onClose={() => undefined} />);
    expect(document.querySelector('[data-state="closing"]')).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('puts header actions before the close button', async () => {
    await openDialog({ headerActions: <Button variant="secondary">v9 · Current</Button> });
    const dialog = screen.getByRole('dialog');
    const buttons = Array.from(dialog.querySelectorAll('button')).map(
      (b) => b.getAttribute('aria-label') ?? b.textContent,
    );
    expect(buttons.slice(0, 2)).toEqual(['v9 · Current', 'Close']);
  });

  it('caps its height when given a maxHeight, and still fits the viewport', async () => {
    await openDialog({ maxHeight: 800 });
    expect(screen.getByRole('dialog')).toHaveStyle({
      maxHeight: 'min(800px, calc(100dvh - 32px))',
    });
  });

  it('draws no dividers by default, and marks the panel when asked', async () => {
    await openDialog();
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-dividers');
  });

  it('with dividers, marks the panel so header, body and footer get hairlines', async () => {
    await openDialog({ dividers: true });
    expect(screen.getByRole('dialog')).toHaveAttribute('data-dividers', 'true');
  });

  it('has no serious axe violations while open', async () => {
    await openDialog({ withField: true });
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(dialogExamples)).toEqual([]);
  });
});
