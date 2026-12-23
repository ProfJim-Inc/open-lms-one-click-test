import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { TouchSized } from '../TouchSized';

afterEach(cleanup);

const draw = (touch: boolean) => (
  <button type="button">{touch ? 'for a thumb' : 'for a mouse'}</button>
);

describe('a control with a touch size', () => {
  it('is in the page at both sizes, so the width can pick one before any script runs', () => {
    renderInTheme(<TouchSized>{draw}</TouchSized>);

    expect(screen.getAllByRole('button', { hidden: true }).map((b) => b.textContent)).toEqual([
      'for a mouse',
      'for a thumb',
    ]);
  });

  it('shows one of the two at a time', () => {
    renderInTheme(<TouchSized>{draw}</TouchSized>);

    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
