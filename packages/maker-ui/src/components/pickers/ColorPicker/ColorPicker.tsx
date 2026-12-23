import type { JSX } from 'react';
import { describedBy, FieldFrame, useControllableState, useFieldId } from '../../internal';
import { defaultColorPickerLabels } from './colorLabels';
import { PickerBody } from './ColorPicker.styles';
import type { ColorPickerProps } from './ColorPicker.types';
import { parseHex } from './colorModel';
import type { Hsv } from './colorModel';
import { ContrastNote } from './ContrastNote';
import { HexField } from './HexField';
import { HueSlider } from './HueSlider';
import { ShadeArea } from './ShadeArea';
import { SwatchGroup } from './SwatchGroup';
import { toSwatches } from './swatchKeys';
import { useHexDraft } from './useHexDraft';
import { useHsv } from './useHsv';

function useColourValue(props: ColorPickerProps) {
  const [raw, setValue] = useControllableState({
    value: props.value,
    defaultValue: props.defaultValue ?? '',
    onChange: props.onChange,
  });
  return { value: parseHex(raw) ?? '', setValue };
}

/** One colour seen three ways: the hex value, the typed draft and the sliders' HSV. */
function usePickerState(props: ColorPickerProps) {
  const { value, setValue } = useColourValue(props);
  const draft = useHexDraft(value, setValue, props.onConfirm);
  const sliders = useHsv(value, toSwatches(props.palette)[0]?.value);
  const pick = (hex: string): void => {
    draft.reset();
    setValue(hex);
  };
  const slide = (hsv: Hsv): void => pick(sliders.set(hsv));
  return { value, draft, hsv: sliders.hsv, pick, slide };
}

interface GroupsProps {
  id: string;
  props: ColorPickerProps;
  palette: string;
  recentLabel: string;
  value: string;
  onPick: (hex: string) => void;
}

function SwatchGroups({ id, props, palette, recentLabel, value, onPick }: GroupsProps) {
  const recent = toSwatches(props.recent ?? []);
  const shared = { value, disabled: props.disabled, onPick };
  return (
    <>
      <SwatchGroup
        id={`${id}-palette`}
        label={palette}
        swatches={toSwatches(props.palette)}
        {...shared}
      />
      {recent.length > 0 ? (
        <SwatchGroup id={`${id}-recent`} label={recentLabel} swatches={recent} {...shared} />
      ) : null}
    </>
  );
}

/** Theme colour: shade area, hue slider, a validated hex field with preview, swatches and contrast. */
export function ColorPicker(props: ColorPickerProps): JSX.Element {
  const { label, hint, disabled } = props;
  const id = useFieldId(props.id);
  const labels = { ...defaultColorPickerLabels, ...props.labels };
  const { value, draft, hsv, pick, slide } = usePickerState(props);
  const slider = { id, hsv, disabled, onChange: slide };
  const hexProps = { id, value, draft, labels, disabled, describedBy: describedBy(id, { hint }) };
  const groups = { id, props, palette: labels.palette, recentLabel: labels.recent, value };
  return (
    <FieldFrame id={id} label={label} labelAs="span" hint={hint} className={props.className}>
      <PickerBody role="group" aria-labelledby={`${id}-label`}>
        <ShadeArea {...slider} label={labels.shade} />
        <HueSlider {...slider} label={labels.hue} />
        <HexField {...hexProps} />
        <SwatchGroups {...groups} onPick={pick} />
        <ContrastNote
          colour={value}
          against={props.contrastAgainst}
          minimum={props.contrastMinimum ?? 4.5}
          labels={labels}
        />
      </PickerBody>
    </FieldFrame>
  );
}
