import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { makerTokens } from '../../../../theme/tokens';
import { IconButton } from '../IconButton';
import { iconButtonExamples } from '../IconButton.examples';
import { CloseIcon } from '../../../../icons';

const icon = <CloseIcon />;

describe('IconButton', () => {
  it('is named by its aria-label', () => {
    renderMaker(<IconButton aria-label="Close">{icon}</IconButton>);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('type', 'button');
  });

  it.each([
    ['sm', makerTokens.controlHeight.sm],
    ['md', makerTokens.controlHeight.md],
    ['lg', makerTokens.controlHeight.lg],
  ] as const)('is a %s square of %ipx', (size, px) => {
    renderMaker(
      <IconButton aria-label="Close" size={size}>
        {icon}
      </IconButton>,
    );
    expect(screen.getByRole('button')).toHaveStyle({ width: `${px}px`, height: `${px}px` });
  });

  it.each(['ghost', 'secondary', 'primary', 'danger'] as const)('renders the %s variant', (v) => {
    renderMaker(
      <IconButton aria-label="More" variant={v}>
        {icon}
      </IconButton>,
    );
    expect(screen.getByRole('button')).toHaveAttribute('data-variant', v);
  });

  it('activates from keyboard and mouse', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderMaker(
      <IconButton aria-label="Close" onClick={onClick}>
        {icon}
      </IconButton>,
    );
    await user.click(screen.getByRole('button'));
    screen.getByRole('button').focus();
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('ignores clicks while disabled or loading', async () => {
    const onClick = vi.fn();
    const { rerender } = renderMaker(
      <IconButton aria-label="Close" disabled onClick={onClick}>
        {icon}
      </IconButton>,
    );
    await userEvent.click(screen.getByRole('button'));
    rerender(
      <IconButton aria-label="Close" loading onClick={onClick}>
        {icon}
      </IconButton>,
    );
    const button = screen.getByRole('button');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('[data-spinner-ring]')).not.toBeNull();
    expect(button.querySelector('[data-icon="close"]')).toBeNull();
  });

  it('forwards ref and hover handlers so a tooltip can wrap it', async () => {
    const ref = createRef<HTMLButtonElement>();
    const onMouseEnter = vi.fn();
    renderMaker(
      <IconButton aria-label="Close" ref={ref} onMouseEnter={onMouseEnter}>
        {icon}
      </IconButton>,
    );
    await userEvent.hover(screen.getByRole('button'));
    expect(ref.current).toBe(screen.getByRole('button'));
    expect(onMouseEnter).toHaveBeenCalled();
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(iconButtonExamples)).toEqual([]);
  });
});
