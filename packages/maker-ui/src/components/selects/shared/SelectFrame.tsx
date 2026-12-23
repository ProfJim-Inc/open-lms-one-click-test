import type { JSX, ReactNode } from 'react';
import { FieldFrame } from '../../internal';
import type { SelectBaseProps } from './base.types';

interface SelectFrameProps extends Pick<
  SelectBaseProps,
  'label' | 'hint' | 'error' | 'className' | 'name' | 'disabled'
> {
  id: string;
  value: string | null;
  children: ReactNode;
}

/** Label, trigger, hint and error; a hidden input carries the value for plain forms. */
export function SelectFrame({
  id,
  value,
  name,
  disabled,
  children,
  ...frame
}: SelectFrameProps): JSX.Element {
  return (
    <FieldFrame id={id} labelAs="span" {...frame}>
      {children}
      {name ? <input type="hidden" name={name} value={value ?? ''} disabled={disabled} /> : null}
    </FieldFrame>
  );
}

/** `aria-labelledby` for a trigger: the field label, then (for buttons) the trigger's own value. */
export function triggerLabelledBy(
  ids: { label: string; trigger: string },
  hasLabel: boolean,
  withValue: boolean,
): string | undefined {
  const parts = [hasLabel ? ids.label : null, withValue ? ids.trigger : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/** Accessible name for the listbox: the text label, else the aria-label. */
export function listName(field: Pick<SelectBaseProps, 'label' | 'aria-label'>): string {
  return typeof field.label === 'string' ? field.label : (field['aria-label'] ?? 'Options');
}
