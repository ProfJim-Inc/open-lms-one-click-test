import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TabIcon, OrganizationIcon } from '../TabIcon';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const icons = () =>
  Array.from(document.head.querySelectorAll('link[rel="icon"]'), (link) =>
    link.getAttribute('href'),
  );
const page = (logo: string | null) => (
  <TabIcon>
    <OrganizationIcon logo={logo} />
  </TabIcon>
);

it('starts with Maker, updates only after decode and restores Maker on removal', async () => {
  vi.stubGlobal(
    'Image',
    class extends Image {
      override decode = vi.fn().mockResolvedValue(undefined);
    },
  );
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,icon');
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(50);
  const view = render(page(null));
  expect(icons()).toEqual(['/maker-icon.svg']);
  await act(async () => view.rerender(page('/learner-api/me/logo?v=1')));
  expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLImageElement), 0, 24, 64, 16);
  expect(icons()).toEqual(['data:image/png;base64,icon']);
  await act(async () => view.rerender(page('/learner-api/me/logo?v=2')));
  expect(drawImage).toHaveBeenCalledTimes(2);
  expect(drawImage.mock.calls[1]?.[0].src).toContain('/learner-api/me/logo?v=2');
  view.rerender(page(null));
  expect(icons()).toEqual(['/maker-icon.svg']);
});

it('keeps the default if the new logo fails and the previous request finishes late', async () => {
  const previous = Promise.withResolvers<void>();
  const draw = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const decode = vi
    .fn()
    .mockReturnValueOnce(previous.promise)
    .mockRejectedValueOnce(new Error('unavailable'));
  vi.stubGlobal(
    'Image',
    class extends Image {
      override decode = decode;
    },
  );
  const view = render(page('/learner-api/me/logo?v=1'));
  await act(async () => view.rerender(page('/learner-api/me/logo?v=2')));
  await act(async () => previous.resolve());
  expect(draw).not.toHaveBeenCalled();
  expect(icons()).toEqual(['/maker-icon.svg']);
});
