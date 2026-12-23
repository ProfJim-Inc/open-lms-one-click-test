import { useRef } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import type { ColorSwatch } from './ColorPicker.types';
import { GroupLabel, SwatchButton, SwatchList, SwatchSection } from './ColorPicker.styles';
import { sameColour } from './colorModel';
import { swatchMove, swatchTabStop } from './swatchKeys';

export interface SwatchGroupProps {
  id: string;
  label: string;
  swatches: readonly Required<ColorSwatch>[];
  value: string;
  disabled?: boolean;
  onPick: (hex: string) => void;
}

type Refs = RefObject<(HTMLButtonElement | null)[]>;

/** Roving focus: arrows, Home and End move focus and pick, as in a radio group. */
function useSwatchKeys(swatches: SwatchGroupProps['swatches'], onPick: (hex: string) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>): void => {
    const target = swatchMove(event.key, index, swatches.length);
    const swatch = target === null ? undefined : swatches[target];
    if (target === null || !swatch) {
      return;
    }
    event.preventDefault();
    refs.current[target]?.focus();
    onPick(swatch.value);
  };
  return { refs, onKeyDown };
}

interface SwatchProps {
  swatch: Required<ColorSwatch>;
  index: number;
  checked: boolean;
  tabbable: boolean;
  refs: Refs;
  group: SwatchGroupProps;
  onKeyDown: (index: number, event: KeyboardEvent<HTMLButtonElement>) => void;
}

function Swatch({ swatch, index, checked, tabbable, refs, group, onKeyDown }: SwatchProps) {
  return (
    <SwatchButton
      ref={(node) => {
        refs.current[index] = node;
      }}
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={swatch.label}
      tabIndex={tabbable ? 0 : -1}
      disabled={group.disabled}
      style={{ background: swatch.value }}
      onClick={() => group.onPick(swatch.value)}
      onKeyDown={(event) => onKeyDown(index, event)}
    />
  );
}

/** Swatches as a radio group with roving focus: Tab enters once, arrows move and pick. */
export function SwatchGroup(props: SwatchGroupProps): JSX.Element {
  const { id, label, swatches, value, disabled, onPick } = props;
  const keys = useSwatchKeys(swatches, onPick);
  const stop = swatchTabStop(swatches, value);
  return (
    <SwatchSection>
      <GroupLabel id={`${id}-label`}>{label}</GroupLabel>
      <SwatchList
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-disabled={disabled || undefined}
      >
        {swatches.map((swatch, index) => (
          <Swatch
            key={swatch.value}
            swatch={swatch}
            index={index}
            checked={sameColour(swatch.value, value)}
            tabbable={index === stop}
            refs={keys.refs}
            group={props}
            onKeyDown={keys.onKeyDown}
          />
        ))}
      </SwatchList>
    </SwatchSection>
  );
}
