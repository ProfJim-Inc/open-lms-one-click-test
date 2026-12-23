import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { Splash } from '../Splash';
import type { SplashMarkArt } from '../Splash';

const markPaths = (container: HTMLElement) =>
  container.querySelectorAll('svg[data-splash="mark"] path');

const brandMark: SplashMarkArt = {
  viewBox: '0 0 10 10',
  paths: [
    { key: 'plate', d: 'M0 0H10V10H0Z', fill: 'white' },
    { key: 'dot', d: 'M5 3A2 2 0 1 1 5 7A2 2 0 1 1 5 3Z', fill: 'teal' },
    { key: 'bar', d: 'M2 8H8V9H2Z', fill: 'gold' },
  ],
};

describe('Splash (the boot loader while a page waits on the server)', () => {
  it('announces loading with its label', () => {
    renderMaker(<Splash label="Loading the admin" />);
    expect(screen.getByRole('status', { name: 'Loading the admin' })).toBeInTheDocument();
  });

  it('draws a neutral default mark when none is given, plate first', () => {
    const { container } = renderMaker(<Splash label="Loading" />);
    const paths = markPaths(container);
    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((path, index) => expect(path).toHaveAttribute('data-step', String(index)));
  });

  it('draws the mark it is given, in order, in that mark’s viewBox', () => {
    const { container } = renderMaker(<Splash label="Loading" mark={brandMark} />);
    const svg = container.querySelector('svg[data-splash="mark"]');
    expect(svg).toHaveAttribute('viewBox', '0 0 10 10');
    const paths = markPaths(container);
    expect(paths).toHaveLength(brandMark.paths.length);
    brandMark.paths.forEach(({ d, fill }, index) => {
      expect(paths[index]).toHaveAttribute('d', d);
      expect(paths[index]).toHaveAttribute('fill', fill);
      expect(paths[index]).toHaveAttribute('data-step', String(index));
    });
  });

  it('keeps rings, orbits and the mark out of the accessibility tree', () => {
    const { container } = renderMaker(<Splash label="Loading" />);
    const stage = container.querySelector('[data-splash="stage"]');
    expect(stage).toHaveAttribute('aria-hidden', 'true');
    expect(stage?.querySelectorAll('[data-splash="ring"]')).toHaveLength(3);
    expect(stage?.querySelectorAll('[data-splash="orbit"]')).toHaveLength(3);
  });

  it('waits out its show delay before fading in, so a fast load never flashes it', () => {
    const { container } = renderMaker(<Splash label="Loading" showDelayMs={250} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue('--splash-delay')).toBe('250ms');
  });
});
