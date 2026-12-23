import { cleanup, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { finishSignIn } from '../../_client/learner-api';
import { FinishConnection } from '../FinishConnection';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_client/learner-api', () => ({ finishSignIn: vi.fn() }));

const show = (over: object = {}) =>
  renderInTheme(
    <StrictMode>
      <FinishConnection state="s" code="c" declined={false} {...over} />
    </StrictMode>,
  );

beforeEach(() => {
  resetNavigation('/connections/return');
  vi.mocked(finishSignIn).mockReset();
});
afterEach(cleanup);

describe('coming back from the provider', () => {
  it('hands over the answer once and goes on, leaving the code out of the history', async () => {
    vi.mocked(finishSignIn).mockResolvedValue({
      ok: true,
      data: { provider: 'google_drive', name: 'Google Drive' },
    });
    show();
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('/settings?connected=google_drive'),
    );
    expect(finishSignIn).toHaveBeenCalledTimes(1);
    expect(finishSignIn).toHaveBeenCalledWith({ state: 's', code: 'c' });
  });

  it.each([
    ['validation_failed', /was not finished, or took too long/],
    ['conflict', /Tell your admin/],
    ['provider_unavailable', /Wait a minute/],
  ])('says what to do after %s, with the way back', async (code, text) => {
    vi.mocked(finishSignIn).mockResolvedValue({
      ok: false,
      failure: { code, status: 400, requestId: null },
    });
    show();
    expect(await screen.findByText(text)).toBeTruthy();
    const back = screen.getByRole('link', { name: 'Back to Settings' });
    expect(back.getAttribute('href')).toBe('/settings');
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it.each([
    [{ declined: true }, /did not allow access/],
    [{ code: '' }, /not complete/],
  ])('sends nothing when there is nothing to finish: %j', (over, text) => {
    show(over);
    expect(screen.getByText(text)).toBeTruthy();
    expect(finishSignIn).not.toHaveBeenCalled();
  });
});
