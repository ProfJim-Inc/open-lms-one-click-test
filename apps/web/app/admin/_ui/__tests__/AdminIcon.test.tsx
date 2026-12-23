import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../test/render';
import { ADMIN_MENU, ADMIN_SECTIONS, entriesOf } from '../../_menu/menu';
import { AdminIcon } from '../AdminIcon';

afterEach(cleanup);

const drawn = (name: Parameters<typeof AdminIcon>[0]['name']): string | null | undefined =>
  renderInTheme(<AdminIcon name={name} />)
    .container.querySelector('svg')
    ?.getAttribute('data-icon');

describe('AdminIcon', () => {
  it.each(['cog', 'orgTree', 'bars', 'bookOpen', 'shieldCheck'] as const)(
    'draws its own %s',
    (name) => {
      expect(drawn(name)).toBe(name);
    },
  );

  it('takes every other glyph from the design system', () => {
    expect(drawn('home')).toBe('home');
  });

  it('gives Settings the cog', () => {
    expect(ADMIN_SECTIONS.settings.icon).toBe('cog');
  });

  it.each([
    ['courses', 'bookOpen'],
    ['analytics', 'bars'],
    ['roles', 'shieldCheck'],
  ])('gives %s the %s glyph', (key, icon) => {
    expect(entriesOf(ADMIN_MENU).find((entry) => entry.key === key)?.icon).toBe(icon);
  });
});
