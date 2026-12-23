import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { stubReducedMotion } from '../../__tests__/helpers/matchMedia';
import { Reveal } from '../Reveal';
import { RevealGroup } from '../RevealGroup';

afterEach(() => vi.unstubAllGlobals());

const reveals = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-maker-reveal]'));

describe('Reveal', () => {
  it('renders its children with the rise-in motion', () => {
    renderMaker(<Reveal>Hello</Reveal>);
    expect(screen.getByText('Hello')).toHaveAttribute('data-motion', 'reveal');
  });

  it('delays by the stagger step per index', () => {
    renderMaker(<Reveal index={3}>Late</Reveal>);
    expect(screen.getByText('Late').style.animationDelay).toBe('150ms');
  });

  it('does not move under reduced motion', () => {
    stubReducedMotion(true);
    renderMaker(<Reveal index={2}>Still</Reveal>);
    const el = screen.getByText('Still');
    expect(el).toHaveAttribute('data-motion', 'static');
    expect(el.style.animationDelay).toBe('');
  });
});

describe('RevealGroup', () => {
  it('staggers children in document order', () => {
    renderMaker(
      <RevealGroup>
        <span>a</span>
        <span>b</span>
        <span>c</span>
      </RevealGroup>,
    );
    expect(reveals().map((el) => el.style.animationDelay)).toEqual(['0ms', '50ms', '100ms']);
    expect(reveals().map((el) => el.textContent)).toEqual(['a', 'b', 'c']);
  });

  it('caps the stagger so long lists do not lag', () => {
    renderMaker(
      <RevealGroup maxSteps={2}>
        {['a', 'b', 'c', 'd'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </RevealGroup>,
    );
    const delays = reveals().map((el) => el.style.animationDelay);
    expect(delays).toEqual(['0ms', '50ms', '100ms', '100ms']);
  });
});

describe('RevealGroup keys', () => {
  const list = (ids: string[]) => (
    <RevealGroup>
      {ids.map((id) => (
        <input key={id} aria-label={id} />
      ))}
    </RevealGroup>
  );

  it('keeps a keyed child mounted when an earlier sibling is removed', () => {
    const { rerender } = renderMaker(list(['a', 'b']));
    const b = screen.getByLabelText('b') as HTMLInputElement;
    fireEvent.change(b, { target: { value: 'typed' } });
    rerender(list(['b']));
    expect(screen.getByLabelText('b')).toBe(b);
    expect(b.value).toBe('typed');
  });
});
