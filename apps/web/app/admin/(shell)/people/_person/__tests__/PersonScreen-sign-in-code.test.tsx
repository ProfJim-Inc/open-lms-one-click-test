import type { SignInCode } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { changePersonAction } from '../../_actions/actions';
import { PersonScreen } from '../PersonScreen';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('../../_actions/actions', () => ({ changePersonAction: vi.fn() }));

const action = vi.mocked(changePersonAction);
beforeEach(() => action.mockReset());
afterEach(cleanup);

async function giveAdmin(state: SignInCode['state']): Promise<string> {
  const { id, permissions } = personWith('admin');
  const person = aPerson({ roles: [held('admin')] });
  action.mockResolvedValue({
    kind: 'done',
    person,
    signInCode: { state, serverRole: 'staff-admin' },
  });
  renderInTheme(
    <PersonScreen
      view={{ kind: 'person', person: aPerson() }}
      viewer={{ id, permissions }}
      added={false}
    />,
  );
  await userEvent.click(screen.getByRole('switch', { name: /^Admin/ }));
  const asked = within(screen.getByRole('alertdialog'));
  await userEvent.click(asked.getByRole('button', { name: 'Give role' }));
  const said = await screen.findByRole(state === 'asked' ? 'status' : 'alert');
  return said.textContent ?? '';
}

describe('what the page says about the one-time code after giving the admin role', () => {
  it('says sign-in asks for it when nothing is left to do', async () => {
    const said = await giveAdmin('asked');

    expect(said).toContain('now has the Admin role');
    expect(said).toContain('will ask them for a one-time code');
    expect(said).not.toContain('Keycloak');
  });

  it.each(['check_device', 'unconfirmed'] as const)(
    'names whose account, where and which role, and the device check: %s',
    async (state) => {
      const said = await giveAdmin(state);

      expect(said).toContain('now has the Admin role');
      expect(said).toContain(aPerson().email);
      expect(said).toContain('in Keycloak, under Users, Role mapping');
      expect(said).toContain('staff-admin');
      expect(said).toMatch(/device (first|must be checked first)/);
    },
  );

  it('says how to finish for someone with no account', async () => {
    const said = await giveAdmin('no_account');

    expect(said).toContain(`no sign-in account for ${aPerson().email}`);
    expect(said).toContain('give it again');
  });
});
