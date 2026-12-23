import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { SkeletonPresets } from '../SkeletonPresets';

const count = (el: HTMLElement, selector = '[data-maker-skeleton]'): number =>
  el.querySelectorAll(selector).length;

describe('SkeletonPresets', () => {
  it('draws a stat card as icon, label, value and delta', () => {
    const { container } = renderMaker(<SkeletonPresets.StatCard />);
    expect(count(container)).toBe(4);
  });

  it('draws one row per table row plus a header', () => {
    const { container } = renderMaker(<SkeletonPresets.TableRows rows={4} columns={3} />);
    expect(count(container, '[data-skeleton-row]')).toBe(5);
    expect(count(container)).toBe(15);
  });

  it('draws one bar per chart bar', () => {
    const { container } = renderMaker(<SkeletonPresets.Chart bars={6} />);
    expect(count(container, '[data-skeleton-bar]')).toBe(6);
  });

  it('draws list rows with an avatar and two lines', () => {
    const { container } = renderMaker(<SkeletonPresets.ListRows rows={3} />);
    expect(count(container, '[data-skeleton-row]')).toBe(3);
    expect(count(container, '[data-maker-skeleton="circle"]')).toBe(3);
  });

  it('draws a card and a page header', () => {
    const card = renderMaker(<SkeletonPresets.Card />);
    expect(count(card.container)).toBeGreaterThan(2);
    const header = renderMaker(<SkeletonPresets.PageHeader />);
    expect(count(header.container)).toBe(2);
  });
});
