import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as glyphs from '../glyphs';
import { CheckIcon, CloseIcon, createIcon, ICON_NAMES, MakerIcon } from '..';
import type { MakerIconName } from '..';

const entries = Object.entries(glyphs);
const nameOf = (exportName: string): string =>
  exportName.charAt(0).toLowerCase() + exportName.slice(1, -'Icon'.length);

describe('icon components', () => {
  it.each(entries)('%s draws the glyph its export name promises', (exportName, Icon) => {
    expect(Icon.iconName).toBe(nameOf(exportName));
    expect(Icon.displayName).toBe(exportName);
  });

  it('lists every glyph once in ICON_NAMES', () => {
    expect(ICON_NAMES).toHaveLength(entries.length);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });

  it.each(entries)('%s matches MakerIcon with the same name', (_exportName, Icon) => {
    const name = Icon.iconName as MakerIconName;
    const named = renderToStaticMarkup(<Icon size={20} strokeWidth={2} />);
    expect(named).toBe(renderToStaticMarkup(<MakerIcon name={name} size={20} strokeWidth={2} />));
  });

  it('defaults to 16px and a 1.8 stroke, hidden from assistive tech', () => {
    const { container } = render(<CloseIcon />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '16');
    expect(svg).toHaveAttribute('stroke-width', '1.8');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('data-icon', 'close');
  });

  it('applies size and stroke width', () => {
    const { container } = render(<CheckIcon size={12} strokeWidth={2.4} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('height', '12');
    expect(svg).toHaveAttribute('stroke-width', '2.4');
  });

  it('createIcon builds an app icon the same way', () => {
    const StarIcon = createIcon('star', 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z');
    const { container } = render(<StarIcon />);
    expect(StarIcon.displayName).toBe('StarIcon');
    expect(container.querySelector('[data-icon="star"] path')).toHaveAttribute('d');
  });
});
