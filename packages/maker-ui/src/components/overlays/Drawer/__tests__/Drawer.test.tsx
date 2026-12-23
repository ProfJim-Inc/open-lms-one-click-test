import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { seriousAxeViolations } from '../../../../test/axe';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { stubResizeObserver } from '../../../../test/resizeObserver';
import { Button } from '../../../actions/Button';
import { Drawer } from '../Drawer';
import { drawerExamples } from '../Drawer.examples';
import type { DrawerProps } from '../Drawer.types';

function Harnessed(props: Partial<DrawerProps>): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <MotionPreference reducedMotion>
      <Button onClick={() => setOpen(true)}>Edit prompt</Button>
      <Button variant="secondary">Page action</Button>
      <Drawer
        title="Edit prompt"
        {...props}
        open={open}
        onClose={(reason) => {
          props.onClose?.(reason);
          setOpen(false);
        }}
        actions={<Button>Save</Button>}
      >
        <input aria-label="Prompt name" />
      </Drawer>
    </MotionPreference>
  );
}

async function openDrawer(props: Partial<DrawerProps> = {}) {
  const user = userEvent.setup();
  renderMaker(<Harnessed {...props} />);
  await user.click(screen.getByRole('button', { name: 'Edit prompt' }));
  return user;
}

const scrim = (): Element | null => document.querySelector('[data-overlay-scrim]');

describe('Drawer', () => {
  it('is a modal dialog on the right at the md width by default', async () => {
    await openDrawer();
    const drawer = screen.getByRole('dialog', { name: 'Edit prompt' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).toHaveAttribute('data-side', 'right');
    expect(drawer).toHaveAttribute('data-width', 'md');
    expect(screen.getByRole('textbox', { name: 'Prompt name' })).toHaveFocus();
  });

  it('shows an eyebrow above the title, outside the dialog name', async () => {
    await openDrawer({ eyebrow: 'Learn session · 18 Nov · 12:37' });
    expect(screen.getByText('Learn session · 18 Nov · 12:37')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Edit prompt' })).toBeInTheDocument();
  });

  it('makes a scrolling body a focusable, named region (axe scrollable-region)', async () => {
    stubResizeObserver();
    const tall = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900);
    const short = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    await openDrawer();
    const body = screen.getByRole('region', { name: 'Edit prompt' });
    expect(body).toHaveAttribute('tabindex', '0');
    tall.mockRestore();
    short.mockRestore();
    vi.unstubAllGlobals();
  });

  it('opens from the left at a chosen width', async () => {
    await openDrawer({ side: 'left', width: 'lg' });
    const drawer = screen.getByRole('dialog');
    expect(drawer).toHaveAttribute('data-side', 'left');
    expect(drawer).toHaveAttribute('data-width', 'lg');
  });

  it('traps focus, closes on Escape and the scrim, and returns focus', async () => {
    const onClose = vi.fn();
    const user = await openDrawer({ onClose });
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledWith('escape');
    expect(screen.getByRole('button', { name: 'Edit prompt' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Edit prompt' }));
    fireEvent.click(scrim() as Element);
    expect(onClose).toHaveBeenLastCalledWith('scrim');
  });

  it('ignores close requests while busy', async () => {
    const onClose = vi.fn();
    const user = await openDrawer({ onClose, busy: true });
    await user.keyboard('{Escape}');
    fireEvent.click(scrim() as Element);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('non-modal: no scrim or scroll lock, and Tab can leave', async () => {
    const user = await openDrawer({ modal: false });
    const drawer = screen.getByRole('dialog', { name: 'Edit prompt' });
    expect(drawer).not.toHaveAttribute('aria-modal');
    expect(scrim()).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(screen.getByRole('textbox')).toHaveFocus();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(drawer).not.toContainElement(document.activeElement as HTMLElement);
  });

  it('non-modal: Escape closes only while focus is inside', async () => {
    const onClose = vi.fn();
    const user = await openDrawer({ modal: false, onClose });
    screen.getByRole('button', { name: 'Page action' }).focus();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    screen.getByRole('textbox').focus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledWith('escape');
    expect(screen.getByRole('button', { name: 'Edit prompt' })).toHaveFocus();
  });

  it('has no serious axe violations while open', async () => {
    await openDrawer();
    expect(await seriousAxeViolations(document.body)).toEqual([]);
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(drawerExamples)).toEqual([]);
  });
});
