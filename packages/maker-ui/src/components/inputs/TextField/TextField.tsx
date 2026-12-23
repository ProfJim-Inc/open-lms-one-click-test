import { useId } from 'react';
import type { JSX } from 'react';
import { describedBy, FieldFrame, frameState } from '../../internal';
import { TextFieldAffix, TextFieldBox, TextFieldInput } from './TextField.styles';
import type { TextFieldProps } from './TextField.types';
import { useCharCount } from './useCharCount';

function counterText(show: boolean, length: number, max: number | undefined): string | undefined {
  return show && max ? `${length}/${max}` : undefined;
}

/** Maker text field: label, hint, error, counter and affixes around one input. */
export function TextField({
  label,
  hint,
  error,
  showCounter = false,
  prefix,
  suffix,
  size = 'md',
  className,
  id,
  ...input
}: TextFieldProps): JSX.Element {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [length, onChange] = useCharCount(input.value, input.defaultValue, input.onChange);
  const counter = counterText(showCounter, length, input.maxLength);
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      counter={counter}
      className={className}
    >
      <TextFieldBox size={size} data-field-frame="" {...frameState({ ...input, error })}>
        {prefix ? <TextFieldAffix>{prefix}</TextFieldAffix> : null}
        <TextFieldInput
          {...input}
          id={fieldId}
          onChange={onChange}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, { hint, error })}
        />
        {suffix ? <TextFieldAffix>{suffix}</TextFieldAffix> : null}
      </TextFieldBox>
    </FieldFrame>
  );
}
