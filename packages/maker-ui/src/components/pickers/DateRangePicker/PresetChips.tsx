import type { JSX } from 'react';
import { PresetChip, PresetList } from './DateRangePicker.styles';
import type { DateRangePreset } from './presets';

export interface PresetChipsProps {
  presets: readonly DateRangePreset[];
  /** Pressed chip: a preset id or 'custom'. */
  activeId: string;
  label: string;
  customLabel: string;
  onPreset: (preset: DateRangePreset) => void;
  onCustom: () => void;
  /** Leading "Any date" chip, pressed when the id is 'any'. */
  any?: { label: string; onPress: () => void };
}

/** Quick ranges as pressable chips, with Custom last. */
export function PresetChips(props: PresetChipsProps): JSX.Element {
  const { presets, activeId, label, customLabel, onPreset, onCustom, any } = props;
  return (
    <PresetList role="group" aria-label={label}>
      {any ? (
        <PresetChip type="button" aria-pressed={activeId === 'any'} onClick={any.onPress}>
          {any.label}
        </PresetChip>
      ) : null}
      {presets.map((preset) => (
        <PresetChip
          key={preset.id}
          type="button"
          aria-pressed={activeId === preset.id}
          onClick={() => onPreset(preset)}
        >
          {preset.label}
        </PresetChip>
      ))}
      <PresetChip type="button" aria-pressed={activeId === 'custom'} onClick={onCustom}>
        {customLabel}
      </PresetChip>
    </PresetList>
  );
}
