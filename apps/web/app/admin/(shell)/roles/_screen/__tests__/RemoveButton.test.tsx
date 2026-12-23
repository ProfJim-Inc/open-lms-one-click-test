import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { RemoveButton } from '../RemoveButton';

afterEach(cleanup);

const LABEL = 'Remove the Creator role from Sam Lee';

describe('Remove on a row of role holders', () => {
  it('is small for a wide page and a thumb high for a narrow one', () => {
    renderInTheme(<RemoveButton label={LABEL} loading={false} onRemove={vi.fn()} />);

    const drawn = screen.getAllByRole('button', { name: LABEL, hidden: true });

    expect(drawn.map((button) => getComputedStyle(button).height)).toEqual(['32px', '48px']);
  });

  it('removes once, from the one that is shown', () => {
    const onRemove = vi.fn();
    renderInTheme(<RemoveButton label={LABEL} loading={false} onRemove={onRemove} />);

    screen.getByRole('button', { name: LABEL }).click();

    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
