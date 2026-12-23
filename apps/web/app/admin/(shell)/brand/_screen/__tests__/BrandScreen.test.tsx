import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import type { BrandView } from '../../../../../_api/brand';
import { STANDARD_LOOK } from '../../../../../_brand/palette';
import { changeLookAction, changePictureAction } from '../actions';
import { BrandScreen } from '../BrandScreen';
import { COPY, failureOf } from '../copy';
import { shrink } from '../shrink';

vi.mock('../actions', () => ({ changeLookAction: vi.fn(), changePictureAction: vi.fn() }));
vi.mock('../shrink', () => ({ shrink: vi.fn() }));

const NONE: BrandView = { look: null, logo: null, background: null };
const BODY = { contentType: 'image/webp', data: 'UklGRg==' } as const;
const PICKED = 'data:image/webp;base64,UklGRg==';
const FILE = new File(['x'], 'office.png', { type: 'image/png' });

const show = (current: Partial<BrandView> = {}) =>
  renderInTheme(<BrandScreen current={{ ...NONE, ...current }} standard="/standard.webp" />);
const button = (name: string) => screen.queryByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const sourceOf = (name: string) => screen.queryByRole('img', { name })?.getAttribute('src');
const choose = (label: string) =>
  userEvent.upload(screen.getByLabelText(label, { selector: 'input' }), FILE);
const color = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) });
async function setColor(label: string, value: string) {
  await userEvent.click(color(label));
  const dialog = within(await screen.findByRole('dialog', { name: label }));
  fireEvent.change(dialog.getAllByRole('textbox')[0] as HTMLElement, { target: { value } });
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(shrink).mockResolvedValue(BODY);
});
afterEach(cleanup);

describe('the Brand page', () => {
  it('starts from the standard look, with nothing to publish', () => {
    show();
    expect(color(COPY.mainColor).textContent).toBe(STANDARD_LOOK.mainColor);
    expect(button(COPY.standardColors)).toBeNull();
    expect(sourceOf(COPY.backgroundAlt)).toBe('/standard.webp');
    expect(button(COPY.publish)?.disabled).toBe(true);
    expect(button(COPY.standardBackground)).toBeNull();
    expect(button(COPY.removeLogo)).toBeNull();
  });

  it('publishes a color, and only that', async () => {
    const look = { ...STANDARD_LOOK, mainColor: '#7A1F2B' };
    vi.mocked(changeLookAction).mockResolvedValue({ kind: 'done', brand: { ...NONE, look } });
    show();
    await setColor(COPY.mainColor, '#7A1F2B');
    expect(changeLookAction).not.toHaveBeenCalled();
    await press(COPY.publish);
    await waitFor(() => expect(screen.getByText(COPY.published)).toBeTruthy());
    expect(changeLookAction).toHaveBeenCalledWith(look);
    expect(changePictureAction).not.toHaveBeenCalled();
    expect(button(COPY.publish)?.disabled).toBe(true);
  });

  it('publishes a logo and a background together', async () => {
    const brand = { look: null, logo: '/logo', background: '/own' };
    vi.mocked(changePictureAction).mockResolvedValue({ kind: 'done', brand });
    show();
    await choose(COPY.chooseLogo);
    await choose(COPY.chooseBackground);
    await waitFor(() => expect(sourceOf(COPY.backgroundAlt)).toBe(PICKED));
    expect(sourceOf(COPY.logoAlt)).toBe(PICKED);
    await press(COPY.publish);
    await waitFor(() => expect(sourceOf(COPY.backgroundAlt)).toBe('/own'));
    expect(vi.mocked(changePictureAction).mock.calls).toEqual([
      ['logo', BODY],
      ['background', BODY],
    ]);
  });

  it('goes back to the standard picture', async () => {
    vi.mocked(changePictureAction).mockResolvedValue({ kind: 'done', brand: NONE });
    show({ background: '/own' });
    await press(COPY.standardBackground);
    expect(sourceOf(COPY.backgroundAlt)).toBe('/standard.webp');
    await press(COPY.publish);
    expect(changePictureAction).toHaveBeenCalledWith('background', null);
  });

  it('forgets a picture taken back before it was published', async () => {
    show();
    await choose(COPY.chooseLogo);
    await press(COPY.removeLogo);
    expect(button(COPY.publish)?.disabled).toBe(true);
  });

  it('says so when a file is not a picture', async () => {
    vi.mocked(shrink).mockResolvedValue(null);
    show();
    await choose(COPY.chooseLogo);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(COPY.unreadable));
    expect(button(COPY.publish)?.disabled).toBe(true);
  });

  it('keeps what was chosen when publishing fails, so it can be tried again', async () => {
    vi.mocked(changeLookAction).mockRejectedValue(new Error('offline'));
    show();
    await setColor(COPY.accentColor, '#C2410C');
    await press(COPY.publish);
    const words = failureOf('unreachable');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(words));
    expect(color(COPY.accentColor).textContent).toBe('#C2410C');
    expect(button(COPY.publish)?.disabled).toBe(false);
  });

  it('remembers the part that was saved when a later one fails', async () => {
    const look = { ...STANDARD_LOOK, mainColor: '#7A1F2B' };
    vi.mocked(changeLookAction).mockResolvedValue({ kind: 'done', brand: { ...NONE, look } });
    vi.mocked(changePictureAction).mockResolvedValueOnce({ kind: 'unreachable' });
    show();
    await setColor(COPY.mainColor, look.mainColor);
    await choose(COPY.chooseLogo);
    await press(COPY.publish);
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));

    vi.mocked(changePictureAction).mockResolvedValue({ kind: 'done', brand: { ...NONE, look } });
    await press(COPY.standardColors);
    await press(COPY.publish);
    await waitFor(() => expect(screen.getByText(COPY.published)).toBeTruthy());
    expect(vi.mocked(changeLookAction).mock.calls).toEqual([[look], [STANDARD_LOOK]]);
  });

  it('has nothing to publish once the first colors are back', async () => {
    show();
    await setColor(COPY.accentColor, '#C2410C');
    expect(button(COPY.publish)?.disabled).toBe(false);
    await press(COPY.standardColors);
    expect(button(COPY.publish)?.disabled).toBe(true);
  });
});
