<!-- index: shade area + hue sliders, hex field, swatch radiogroups, recent, WCAG ratio + AA lozenge -->

# ColorPicker

Theme-editor colour field (v14 `.cpick`): a shade area, a hue slider, a live preview swatch and hex field, preset swatches, optional recent swatches and WCAG contrast feedback. Inline; put it in a popover or card as the screen needs (v14 sizes it 264 wide).

```tsx
import { ColorPicker, pushRecent } from '@open-lms/maker-ui';

// Push to recent on commit (focus leaves the picker), never on each change.
const commitRecent = (event: FocusEvent<HTMLDivElement>) => {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    setRecent((list) => pushRecent(list, colour, 6));
  }
};

<div onBlur={commitRecent}>
  <ColorPicker
    label="Primary text"
    value={colour}
    onChange={setColour}
    onConfirm={closePopover}
    palette={themeColours}
    recent={recent}
    contrastAgainst={theme.background}
  />
</div>;
```

## Props

| Prop              | Type                              | Default  | Notes                                                              |
| ----------------- | --------------------------------- | -------- | ------------------------------------------------------------------ |
| `label`           | `ReactNode`                       | required | names the picker group                                             |
| `value`           | `string`                          | none     | controlled hex                                                     |
| `defaultValue`    | `string`                          | `''`     |                                                                    |
| `onChange`        | `(hex: string) => void`           | none     | `#RRGGBB`; on each slider move, swatch pick or valid typed hex     |
| `onConfirm`       | `(hex: string) => void`           | none     | Enter on a valid hex; close a popover here                         |
| `palette`         | `(string \| { value, label? })[]` | required | swatch names default to the hex; the first seeds an empty picker   |
| `recent`          | `string[]`                        | none     | the app keeps the list (`pushRecent` on commit); hidden when empty |
| `contrastAgainst` | `string`                          | none     | shows "Contrast 4.54:1" and an AA pass / fail lozenge              |
| `contrastMinimum` | `number`                          | `4.5`    | 3 for large text and UI parts                                      |
| `labels`          | `Partial<ColorPickerLabels>`      | English  |                                                                    |
| `hint`            | `ReactNode`                       | none     |                                                                    |
| `disabled`        | `boolean`                         | `false`  |                                                                    |

## Behaviour

- Top to bottom: shade area (saturation across, value up), hue rail, preview and hex, swatches, contrast.
- The sliders keep their own HSV, so the hue survives a drag through greys and black; a typed hex or a swatch moves both thumbs.
- With no value, the sliders start from the first palette colour and the hex field stays empty.
- Hex accepts 3 or 6 digits, with or without `#`, any case; it shows and emits `#RRGGBB`.
- A valid hex commits as it is typed; the preview follows. An invalid hex is flagged on Enter or blur (`aria-invalid`, described by the error) and cleared by the next edit. Enter is ignored while an IME is composing.
- The ratio is floored to two places, so a near miss (4.48) never reads as 4.5.

## Keyboard

- **Shade** (`role="slider"`, `aria-valuetext` is the hex): arrows move saturation (left, right) and value (up, down) by 0.02, or 0.1 with Shift. Pointer drag uses pointer capture.
- **Hue** (`role="slider"`, 0–360): Left / Down and Right / Up turn by 4°, or 20° with Shift, wrapping round.
- **Hex**: Enter on a valid hex calls `onConfirm`.

Update `recent` on commit, not in `onChange`: arrows pick as they move, so reordering on each change would shuffle the row under the arrow keys.

Each swatch row is a `radiogroup` with roving focus: Tab enters at the chosen swatch (else the first), arrows move and pick (wrapping), Home / End jump to the ends.

## Pure helpers

`parseHex`, `hexToRgb`, `rgbToHex`, `rgbToHsv`, `hsvToRgb`, `hexToHsv`, `hsvToHex`, `relativeLuminance`, `contrastRatio`, `contrastCheck`, `sameColour`, `pushRecent`, `formatRatio`.

## Don't

- Don't use `<input type="color">`; it is a native picker.
- Don't reorder `recent` on every `onChange`.
- Don't judge contrast from a rounded ratio.

## Examples

`colorPickerExamples`: Shade, hue and hex, No colour yet, With recent colours, Contrast passes, Contrast fails, Large text (3:1), Disabled.
