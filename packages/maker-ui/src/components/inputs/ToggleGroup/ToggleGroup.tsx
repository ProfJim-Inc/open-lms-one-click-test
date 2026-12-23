import type { JSX } from 'react';
import { ToggleOptionRoot, ToggleTrack } from './ToggleGroup.styles';
import type { ToggleGroupProps } from './ToggleGroup.types';

/** A few choices side by side with one always chosen, such as a list filter. */
export function ToggleGroup(props: ToggleGroupProps): JSX.Element {
  const { options, value, onChange, ...root } = props;
  return (
    <ToggleTrack {...root} role="group">
      {options.map((option) => (
        <ToggleOptionRoot
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => (option.value === value ? undefined : onChange(option.value))}
        >
          {option.label}
        </ToggleOptionRoot>
      ))}
    </ToggleTrack>
  );
}
