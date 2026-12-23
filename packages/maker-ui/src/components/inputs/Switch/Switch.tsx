import { useId } from 'react';
import type { JSX } from 'react';
import { ChoiceLabel, ChoiceRoot, choiceAria, useControllableState } from '../../internal';
import { SwitchTrack } from './Switch.styles';
import type { SwitchProps } from './Switch.types';

/** Maker on/off switch (`role="switch"`); Space and Enter toggle it. */
export function Switch({
  checked,
  defaultChecked = false,
  onChange,
  label,
  description,
  id,
  className,
  onClick,
  ...rest
}: SwitchProps): JSX.Element {
  const autoId = useId();
  const baseId = id ?? autoId;
  const [on, setOn] = useControllableState({
    value: checked,
    defaultValue: defaultChecked,
    onChange,
  });
  return (
    <ChoiceRoot className={className} data-disabled={rest.disabled || undefined}>
      <SwitchTrack
        {...choiceAria(baseId, { label, description })}
        {...rest}
        id={baseId}
        type="button"
        role="switch"
        aria-checked={on}
        onClick={(event) => {
          onClick?.(event);
          setOn(!on);
        }}
      />
      <ChoiceLabel id={baseId} label={label} description={description} />
    </ChoiceRoot>
  );
}
