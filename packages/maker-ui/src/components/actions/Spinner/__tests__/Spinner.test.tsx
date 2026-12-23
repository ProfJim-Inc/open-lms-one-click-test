import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makerTokens } from '../../../../theme/tokens';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { Spinner } from '../Spinner';
import { spinnerExamples } from '../Spinner.examples';

function mockReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('Spinner', () => {
  it('is decorative without a label', () => {
    const { container } = renderMaker(<Spinner />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces its label as a status when standalone', () => {
    renderMaker(<Spinner label="Loading people" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading people');
  });

  it.each([
    ['xs', 16],
    ['sm', 18],
    ['md', 20],
    ['lg', 24],
  ] as const)('sizes %s to %ipx', (size, px) => {
    renderMaker(<Spinner size={size} label="Loading" />);
    const ring = screen.getByRole('status').querySelector('[data-spinner-ring]');
    expect(ring).toHaveStyle({ width: `${px}px`, height: `${px}px` });
  });

  it('inherits the text colour', () => {
    renderMaker(
      <span data-testid="host" style={{ color: makerTokens.status.error.fg }}>
        <Spinner label="Loading" />
      </span>,
    );
    const ring = screen.getByRole('status').querySelector('[data-spinner-ring]');
    const hostColour = getComputedStyle(screen.getByTestId('host')).color;
    expect(getComputedStyle(ring as Element).borderTopColor).toBe(hostColour);
  });

  it('spins by default and stays static under reduced motion', () => {
    mockReducedMotion(false);
    const { unmount } = renderMaker(<Spinner label="Loading" />);
    expect(screen.getByRole('status')).not.toHaveAttribute('data-static');
    unmount();
    mockReducedMotion(true);
    renderMaker(<Spinner label="Loading" />);
    expect(screen.getByRole('status')).toHaveAttribute('data-static', 'true');
  });

  it('has no serious axe violations in its examples', async () => {
    expect(await auditExampleSet(spinnerExamples)).toEqual([]);
  });
});
