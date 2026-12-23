import { useId, useLayoutEffect, useRef } from 'react';
import type { JSX } from 'react';
import { ChoiceLabel, ChoiceRoot, choiceAria, mergeRefs } from '../../internal';
import { CheckboxBox, CheckboxControl, CheckboxInput } from './Checkbox.styles';
import type { CheckboxProps } from './Checkbox.types';
import { CheckIcon, MinusIcon } from '../../../icons';

/** The drawn tick, or a dash when indeterminate. */
function CheckboxMark({ indeterminate }: { indeterminate: boolean }): JSX.Element {
  const Mark = indeterminate ? MinusIcon : CheckIcon;
  return <Mark size={14} strokeWidth={2.4} />;
}

/** The input's indeterminate state, which only a DOM property can set. */
function useIndeterminate(indeterminate: boolean) {
  const own = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (own.current) {
      own.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);
  return own;
}

/** Maker checkbox with an indeterminate state; the native input is invisible, the box is drawn. */
export function Checkbox({
  indeterminate = false,
  label,
  description,
  row = false,
  onChange,
  id,
  className,
  ref,
  ...input
}: CheckboxProps): JSX.Element {
  const autoId = useId();
  const baseId = id ?? autoId;
  const own = useIndeterminate(indeterminate);
  return (
    <ChoiceRoot
      className={className}
      data-disabled={input.disabled || undefined}
      data-row={row || undefined}
    >
      <CheckboxControl>
        <CheckboxInput
          {...choiceAria(baseId, { label, description })}
          {...input}
          ref={mergeRefs(own, ref)}
          id={baseId}
          type="checkbox"
          onChange={(event) => onChange?.(event.target.checked)}
        />
        <CheckboxBox data-checkbox-box="" aria-hidden="true">
          <CheckboxMark indeterminate={indeterminate} />
        </CheckboxBox>
      </CheckboxControl>
      <ChoiceLabel id={baseId} label={label} description={description} />
    </ChoiceRoot>
  );
}
