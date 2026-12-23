import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetNavigation } from '../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../test/render';
import type { LearnerAccount, LearnerPerson } from '../../types';
import { Frame } from '../Frame';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);

const PERSON: LearnerPerson = { name: 'Li Mei Wei', hasAdminAccess: true };
const ACCOUNT: LearnerAccount = { email: 'li.wei@example.org', canChangeName: false };
const BRAND = { logo: 'Example', picture: null, owner: 'Example' };

function openMenu(person: Partial<LearnerPerson> = {}, account: LearnerAccount | null = ACCOUNT) {
  const shown = { ...PERSON, ...person };
  renderInTheme(
    <Frame
      person={shown}
      account={account}
      brand={BRAND}
      look={null}
      background={null}
      signOutPath="/sign-out"
    >
      <h1>Page</h1>
    </Frame>,
  );
  const button = screen.getByText(`${shown.name}, open menu`).closest('summary')!;
  const menu = button.parentElement as HTMLDetailsElement;
  menu.open = true;
  return { button, menu: within(menu) };
}

beforeEach(() => resetNavigation('/'));
afterEach(cleanup);

describe('who the account menu is for', () => {
  it.each([
    ['Li Mei Wei', 'LW'],
    ['Asha', 'A'],
  ])('opens from a button with the initials of %s, as the admin avatar has them', (name, two) => {
    const { button } = openMenu({ name });
    expect(button.querySelector('[aria-hidden]')?.textContent).toBe(two);
  });

  it('shows the name with the email under it', () => {
    const { menu } = openMenu();
    const [name, email] = [menu.getByText('Li Mei Wei'), menu.getByText('li.wei@example.org')];
    expect(name.compareDocumentPosition(email)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the email once when there is no name', () => {
    const { menu } = openMenu({ name: ACCOUNT.email });
    expect(menu.getAllByText(ACCOUNT.email)).toHaveLength(1);
  });

  it('shows the name alone when nothing more is known', () => {
    expect(openMenu({}, null).menu.getByText('Li Mei Wei')).toBeTruthy();
  });
});

describe('the rows of the account menu', () => {
  it('sets them apart from the person with a line', () => {
    const { menu } = openMenu();
    const line = menu.getByRole('separator');
    const after = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(menu.getByText('Li Mei Wei').compareDocumentPosition(line)).toBe(after);
    expect(line.compareDocumentPosition(menu.getByText('Analytics'))).toBe(after);
  });

  it.each([
    ['Analytics', 'chart'],
    ['Admin area', 'shield'],
    ['Sign out', 'signOut'],
  ])('gives %s an icon that a screen reader does not hear', (text, icon) => {
    const row = openMenu().menu.getByText(text);
    const drawn = row.querySelector('svg');
    expect(drawn?.getAttribute('data-icon')).toBe(icon);
    expect(drawn?.getAttribute('aria-hidden')).toBe('true');
    expect(row.textContent).toBe(text);
  });
});
