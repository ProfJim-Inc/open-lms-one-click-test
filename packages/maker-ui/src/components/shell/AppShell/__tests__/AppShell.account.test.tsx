import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderMaker } from '../../../../test/render';
import { ShellAccount } from '../../ShellAccount';
import { AppShell } from '../AppShell';
import type { AppShellProps } from '../AppShell.types';
import { EXAMPLE_NAV } from '../appShellExampleData';
import { placeAccount } from '../shellModel';

function renderShell(props: Partial<AppShellProps>) {
  return renderMaker(
    <AppShell
      nav={EXAMPLE_NAV}
      account={<ShellAccount name="Sam Adeyemi" role="Admin" />}
      {...props}
    >
      <p>Body</p>
    </AppShell>,
  );
}

const account = () => screen.getByText('Sam Adeyemi');

describe('AppShell accountPlacement', () => {
  it('keeps the account in the topbar by default', () => {
    renderShell({ navMode: 'rail' });
    expect(screen.getByRole('banner')).toContainElement(account());
  });

  it('puts the account at the foot of the rail, and drops the empty topbar', () => {
    const { container } = renderShell({ navMode: 'rail', accountPlacement: 'rail' });
    expect(screen.queryByRole('banner')).toBeNull();
    expect(container.querySelector('[data-on-rail]')).toContainElement(account());
  });

  it('keeps the account in the phone bar on phones', () => {
    renderShell({ navMode: 'phone', accountPlacement: 'rail' });
    expect(screen.getByRole('banner')).toContainElement(account());
  });
});

describe('placeAccount', () => {
  const slots = { title: 'T', account: 'A' };

  it.each([
    ['topbar', 'rail', { topbar: slots, foot: null }],
    ['rail', 'phone', { topbar: slots, foot: null }],
    ['rail', 'rail', { topbar: { title: 'T', account: undefined }, foot: 'A' }],
    ['rail', 'full', { topbar: { title: 'T', account: undefined }, foot: 'A' }],
  ] as const)('placement %s in %s', (placement, layout, expected) => {
    expect(placeAccount(slots, placement, layout)).toEqual(expected);
  });
});
