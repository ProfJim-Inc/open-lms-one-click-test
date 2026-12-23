import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import type { AiCoachView } from '../../../../../../_api/ai-coach';
import { changeCoachAction, changeCoachPictureAction } from '../actions';
import { AiCoachScreen } from '../AiCoachScreen';
import type { InstallCoach } from '../AiCoachFields';
import { COPY } from '../copy';

vi.mock('../actions', () => ({ changeCoachAction: vi.fn(), changeCoachPictureAction: vi.fn() }));
vi.mock('../../../../../_ui/settings', () => ({ SettingsTabs: () => null }));

const ENTRY = {
  key: 'ai-coach',
  label: 'AI coach',
  path: '/admin/settings/ai-coach',
  icon: 'chat',
  summary: 'The coach your people see.',
} as const;
const NONE: AiCoachView = { isOn: true, name: null, url: null, picture: null };
const INSTALL: InstallCoach = { name: 'Coach', picture: null, url: null };
const LINK = 'https://coach.example.org/i/1';

const show = (current: Partial<AiCoachView> = {}, install: Partial<InstallCoach> = {}) =>
  renderInTheme(
    <AiCoachScreen
      entry={ENTRY as never}
      current={{ ...NONE, ...current }}
      install={{ ...INSTALL, ...install }}
    />,
  );
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('open', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the AI coach page', () => {
  it('saves only what changed, and says when learners see it', async () => {
    show();
    expect(button(COPY.save).disabled).toBe(true);
    type(COPY.name, ' Ada ');
    type(COPY.link, LINK);
    const coach = { isOn: true, name: 'Ada', url: LINK };
    vi.mocked(changeCoachAction).mockResolvedValue({ kind: 'done', coach: { ...NONE, ...coach } });
    fireEvent.click(button(COPY.save));
    expect(await screen.findByText(COPY.saved)).toBeTruthy();
    expect(changeCoachAction).toHaveBeenCalledWith(coach);
    expect(changeCoachPictureAction).not.toHaveBeenCalled();
    await waitFor(() => expect(button(COPY.save).disabled).toBe(true));
  });

  it('switches the coach off', async () => {
    show({ name: 'Ada', url: LINK });
    fireEvent.click(screen.getByRole('switch', { name: COPY.show }));
    vi.mocked(changeCoachAction).mockResolvedValue({ kind: 'refused' });
    fireEvent.click(button(COPY.save));
    expect(await screen.findByText(/^Your account may not change this/)).toBeTruthy();
    expect(changeCoachAction).toHaveBeenCalledWith({ isOn: false, name: 'Ada', url: LINK });
    expect(button(COPY.save).disabled).toBe(false);
  });

  it.each(['http://coach.example.org', 'javascript:alert(1)', 'coach'])(
    'neither saves nor opens the link "%s"',
    (link) => {
      show();
      type(COPY.link, link);
      expect(screen.getByText(COPY.badLink)).toBeTruthy();
      expect(button(COPY.save).disabled).toBe(true);
      expect(button(COPY.tryIt).disabled).toBe(true);
    },
  );

  it('tries the link that is typed, else the one of the install', () => {
    show({}, { url: 'https://install.example.org/' });
    fireEvent.click(button(COPY.tryIt));
    expect(window.open).toHaveBeenLastCalledWith(
      'https://install.example.org/',
      '_blank',
      'noopener,noreferrer',
    );
    type(COPY.link, LINK);
    fireEvent.click(button(COPY.tryIt));
    expect(window.open).toHaveBeenLastCalledWith(LINK, '_blank', 'noopener,noreferrer');
  });

  it('takes the picture away', async () => {
    show({ picture: '/learner-api/me/coach-picture?v=1' });
    fireEvent.click(button(COPY.removePicture));
    expect(screen.queryByRole('img', { name: 'Coach' })).toBeNull();
    vi.mocked(changeCoachPictureAction).mockResolvedValue({ kind: 'done', coach: NONE });
    fireEvent.click(button(COPY.save));
    expect(await screen.findByText(COPY.saved)).toBeTruthy();
    expect(changeCoachPictureAction).toHaveBeenCalledWith(null);
  });
});
