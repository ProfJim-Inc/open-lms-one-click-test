import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { stubReducedMotion } from '../../__tests__/helpers/matchMedia';
import { Skeleton } from '../Skeleton';
import { motionDurations } from '../../motion.tokens';

afterEach(() => vi.unstubAllGlobals());

function blocks(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-maker-skeleton]'));
}

describe('Skeleton', () => {
  it('renders a full-width rect by default', () => {
    const { container } = renderMaker(<Skeleton />);
    const [block] = blocks(container);
    expect(block).toHaveAttribute('data-maker-skeleton', 'rect');
    expect(block).toHaveStyle({ width: '100%' });
  });

  it('applies width, height and radius', () => {
    const { container } = renderMaker(<Skeleton width={120} height={32} radius={12} />);
    expect(blocks(container)[0]).toHaveStyle({
      width: '120px',
      height: '32px',
      borderRadius: '12px',
    });
  });

  it('renders one block per text line with a shorter last line', () => {
    const { container } = renderMaker(<Skeleton variant="text" lines={3} />);
    const lines = blocks(container);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toHaveStyle({ width: '100%' });
    expect(lines[2]).toHaveStyle({ width: '60%' });
  });

  it('keeps a single text line full width', () => {
    const { container } = renderMaker(<Skeleton variant="text" />);
    expect(blocks(container)).toHaveLength(1);
    expect(blocks(container)[0]).toHaveStyle({ width: '100%' });
  });

  it('renders a circle with equal sides from its width', () => {
    const { container } = renderMaker(<Skeleton variant="circle" width="50%" />);
    const style = blocks(container)[0]?.getAttribute('style') ?? '';
    expect(style).toContain('width: 50%');
    expect(style).toContain('height: auto');
    expect(style).toContain('aspect-ratio: 1');
    expect(style).toContain('border-radius: 50%');
  });

  it('defaults a circle to 40px and keeps an explicit height', () => {
    const { container } = renderMaker(
      <>
        <Skeleton variant="circle" />
        <Skeleton variant="circle" width={40} height={32} />
      </>,
    );
    const [plain, sized] = blocks(container);
    expect(plain).toHaveStyle({ width: '40px' });
    expect(sized).toHaveStyle({ width: '40px', height: '32px' });
    expect(sized?.getAttribute('style')).not.toContain('aspect-ratio');
  });

  it('is hidden from assistive tech', () => {
    const { container } = renderMaker(<Skeleton variant="text" lines={2} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('shimmers on the shared page clock', () => {
    vi.spyOn(performance, 'now').mockReturnValue(2000);
    const { container } = renderMaker(<Skeleton />);
    const [block] = blocks(container);
    if (!block) {
      throw new Error('no skeleton block rendered');
    }
    expect(block).toHaveAttribute('data-motion', 'shimmer');
    expect(block.style.animationDelay).toBe(`-${2000 % motionDurations.shimmer}ms`);
    vi.restoreAllMocks();
  });

  it('shows a static fill under reduced motion', () => {
    stubReducedMotion(true);
    const { container } = renderMaker(<Skeleton />);
    expect(blocks(container)[0]).toHaveAttribute('data-motion', 'static');
  });
});
