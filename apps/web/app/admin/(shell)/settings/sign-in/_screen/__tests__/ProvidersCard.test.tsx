import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import type { SignInWays } from '../../../../../../_auth/sign-in-ways';
import { ProvidersCard } from '../ProvidersCard';

afterEach(cleanup);

const GOOGLE = { alias: 'google', label: 'Sign in with Google' };

describe('the ways to sign in', () => {
  const card = () => within(screen.getByRole('region', { name: 'Ways to sign in' }));
  const rows = () => card().queryAllByRole('listitem');
  const show = (ways: SignInWays) => renderInTheme(<ProvidersCard ways={ways} />);

  it('lists the password first, then each provider as its button reads, with its short name', () => {
    show({ kind: 'known', password: true, providers: [GOOGLE] });
    expect(rows()).toHaveLength(2);
    expect(rows()[0]?.textContent).toContain('Email and password');
    expect(rows()[1]?.textContent).toContain('Sign in with Google');
    expect(rows()[1]?.textContent).toContain('Short name: google');
  });

  it('leaves the password out when the page does not ask for one', () => {
    show({ kind: 'known', password: false, providers: [GOOGLE] });
    expect(rows()).toHaveLength(1);
    expect(card().queryByText('Email and password')).toBeNull();
  });

  it('says so when everyone goes straight to one provider', () => {
    show({ kind: 'known', password: false, providers: [{ alias: 'work-sso', label: null }] });
    expect(rows()[0]?.textContent).toContain('work-sso');
    expect(card().getByText(/goes straight here/)).toBeTruthy();
  });

  it('shows no list when it could not be read, and does not call sign-in broken', () => {
    show({ kind: 'unknown' });
    expect(rows()).toHaveLength(0);
    expect(card().getByText(/could not be read .* does not mean sign-in is down/)).toBeTruthy();
  });

  it('says where they are changed and links the guide, with nothing to switch or press', () => {
    show({ kind: 'known', password: true, providers: [GOOGLE] });
    expect(card().getByText(/identity provider \(Keycloak\), not in the LMS/)).toBeTruthy();
    expect(card().getByRole('link', { name: /Google, Microsoft Entra or Okta/ })).toBeTruthy();
    for (const role of ['switch', 'checkbox', 'button', 'combobox']) {
      expect(card().queryByRole(role)).toBeNull();
    }
  });
});
