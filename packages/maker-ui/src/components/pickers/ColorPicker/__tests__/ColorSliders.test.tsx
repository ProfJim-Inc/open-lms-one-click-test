import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { stubPointerEvent } from '../../../../test/pointerEvent';
import { renderMaker } from '../../../../test/render';
import { ColorPicker } from '../ColorPicker';
import type { ColorPickerProps } from '../ColorPicker.types';

beforeAll(stubPointerEvent);

const palette = [
  { value: '#10515A', label: 'Teal' },
  { value: '#FF0000', label: 'Red' },
  { value: '#808080', label: 'Grey' },
];

function setup(props: Partial<ColorPickerProps> = {}) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  renderMaker(
    <ColorPicker
      label="Primary accent"
      palette={palette}
      defaultValue="#FF0000"
      onChange={onChange}
      {...props}
    />,
  );
  return { user, onChange };
}

const shade = () => screen.getByRole('slider', { name: 'Shade' });
const hue = () => screen.getByRole('slider', { name: 'Hue' });
const hex = () => screen.getByRole('textbox', { name: 'Hex colour' });

// jsdom lays nothing out: give a slider a 200 × 100 box at (10, 20).
function layOut(element: HTMLElement): void {
  element.getBoundingClientRect = () => new DOMRect(10, 20, 200, 100);
}

function drag(element: HTMLElement, points: readonly [number, number][]): void {
  layOut(element);
  const [first, ...rest] = points;
  fireEvent.pointerDown(element, {
    pointerId: 1,
    button: 0,
    clientX: first?.[0],
    clientY: first?.[1],
  });
  rest.forEach(([clientX, clientY]) =>
    fireEvent.pointerMove(element, { pointerId: 1, clientX, clientY }),
  );
  fireEvent.pointerUp(element, { pointerId: 1 });
}

describe('ColorPicker shade area', () => {
  it('is a named slider that reads out the hex', () => {
    setup();
    expect(shade()).toHaveAttribute('aria-valuetext', '#FF0000');
    expect(shade()).toHaveAttribute('aria-valuenow', '100');
    expect(shade()).toHaveAttribute('tabindex', '0');
  });

  it('picks saturation across and value up as it is dragged, then stops', () => {
    const { onChange } = setup();
    drag(shade(), [
      [210, 20],
      [110, 70],
    ]);
    expect(onChange).toHaveBeenNthCalledWith(1, '#FF0000');
    expect(onChange).toHaveBeenLastCalledWith('#804040');
    expect(shade()).toHaveFocus();
    expect(hex()).toHaveValue('#804040');
    fireEvent.pointerMove(shade(), { pointerId: 1, clientX: 10, clientY: 120 });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('clamps a drag that leaves the area', () => {
    const { onChange } = setup();
    drag(shade(), [[-50, 400]]);
    expect(onChange).toHaveBeenLastCalledWith('#000000');
  });

  it('moves by 0.02 with the arrows and 0.1 with Shift', async () => {
    const { user, onChange } = setup();
    shade().focus();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith('#FF0505');
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(onChange).toHaveBeenLastCalledWith('#E60505');
    expect(shade()).toHaveAttribute('aria-valuetext', '#E60505');
  });

  it('keeps the hue while it passes through black', async () => {
    const { user, onChange } = setup({ defaultValue: '#0000FF' });
    shade().focus();
    await user.keyboard('{Shift>}' + '{ArrowDown}'.repeat(10) + '{/Shift}');
    expect(onChange).toHaveBeenLastCalledWith('#000000');
    await user.keyboard('{Shift>}' + '{ArrowUp}'.repeat(10) + '{/Shift}');
    expect(onChange).toHaveBeenLastCalledWith('#0000FF');
  });
});

describe('ColorPicker hue slider', () => {
  it('is a named 0–360 slider', () => {
    setup({ defaultValue: '#10515A' });
    expect(hue()).toHaveAttribute('aria-valuemin', '0');
    expect(hue()).toHaveAttribute('aria-valuemax', '360');
    expect(hue()).toHaveAttribute('aria-valuenow', '187');
  });

  it('turns the hue as it is dragged, keeping saturation and value', () => {
    const { onChange } = setup();
    drag(hue(), [
      [110, 25],
      [77, 25],
    ]);
    expect(onChange).toHaveBeenNthCalledWith(1, '#00FFFF');
    expect(onChange).toHaveBeenLastCalledWith('#00FF03');
    expect(hue()).toHaveAttribute('aria-valuenow', '121');
  });

  it('steps by 4° with the arrows and 20° with Shift, wrapping below 0', async () => {
    const { user } = setup();
    hue().focus();
    await user.keyboard('{ArrowRight}');
    expect(hue()).toHaveAttribute('aria-valuenow', '4');
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(hue()).toHaveAttribute('aria-valuenow', '344');
    expect(shade()).toHaveAttribute('aria-valuetext', '#FF0044');
  });
});

describe('ColorPicker sliders follow the hex', () => {
  it('moves both thumbs when a valid hex is typed', async () => {
    const { user } = setup();
    await user.clear(hex());
    await user.type(hex(), '#10515a');
    expect(hue()).toHaveAttribute('aria-valuenow', '187');
    expect(shade()).toHaveAttribute('aria-valuetext', '#10515A');
  });

  it('moves both thumbs when a swatch is picked', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'Teal' }));
    expect(hue()).toHaveAttribute('aria-valuenow', '187');
    expect(shade()).toHaveAttribute('aria-valuenow', '82');
  });

  it('starts from the first theme colour when there is no value', () => {
    setup({ defaultValue: '' });
    expect(shade()).toHaveAttribute('aria-valuetext', '#10515A');
    expect(hex()).toHaveValue('');
  });

  it('confirms on Enter with a valid hex only', async () => {
    const onConfirm = vi.fn();
    const { user } = setup({ onConfirm });
    await user.clear(hex());
    await user.type(hex(), '#12{Enter}');
    expect(onConfirm).not.toHaveBeenCalled();
    await user.type(hex(), '3{Enter}');
    expect(onConfirm).toHaveBeenCalledWith('#112233');
  });
});

describe('ColorPicker sliders when disabled', () => {
  it('ignores pointer and keys and leaves the tab order', async () => {
    const { user, onChange } = setup({ disabled: true });
    expect(shade()).toHaveAttribute('aria-disabled', 'true');
    expect(hue()).toHaveAttribute('tabindex', '-1');
    drag(shade(), [[10, 20]]);
    hue().focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).not.toHaveBeenCalled();
  });
});
