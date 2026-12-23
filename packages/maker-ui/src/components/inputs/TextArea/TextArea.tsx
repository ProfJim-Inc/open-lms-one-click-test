import { useId, useState } from 'react';
import type { ChangeEvent, JSX } from 'react';
import { describedBy, FieldFrame, frameState } from '../../internal';
import { TextAreaBox, TextAreaInput } from './TextArea.styles';
import type { TextAreaProps } from './TextArea.types';

const lengthOf = (value: unknown): number =>
  value === undefined || value === null ? 0 : String(value).length;

/** The length the counter shows: the controlled value's, or what has been typed so far. */
function useLength(area: Pick<TextAreaProps, 'value' | 'defaultValue'>) {
  const [typed, setTyped] = useState(lengthOf(area.defaultValue));
  const length = area.value === undefined ? typed : lengthOf(area.value);
  return [length, setTyped] as const;
}

/** Maker multi-line field: label, hint, error and counter around one textarea in a field surface. */
export function TextArea({
  label,
  hint,
  error,
  showCounter = false,
  resize = 'vertical',
  className,
  id,
  onChange,
  ...area
}: TextAreaProps): JSX.Element {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [length, setTyped] = useLength(area);
  const change = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setTyped(event.target.value.length);
    onChange?.(event);
  };
  const counter = showCounter && area.maxLength ? `${length}/${area.maxLength}` : undefined;
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      counter={counter}
      className={className}
    >
      <TextAreaBox resize={resize} {...frameState({ ...area, error })}>
        <TextAreaInput
          {...area}
          id={fieldId}
          onChange={change}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, { hint, error })}
        />
      </TextAreaBox>
    </FieldFrame>
  );
}
