import type { ButtonHTMLAttributes, JSX, ReactNode, Ref } from 'react';
import { frameState } from '../../internal';
import type { SelectSize } from './option.types';
import { TriggerButton, TriggerChevron, TriggerValue } from './SelectTrigger.styles';
import { ChevronDownIcon } from '../../../icons';

export interface SelectTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size: SelectSize;
  open: boolean;
  /** The chosen label, or null to show the placeholder. */
  display: string | null;
  placeholder: string;
  error?: ReactNode;
  readOnly?: boolean;
  /** A set list filter (teal look). */
  active?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const CHEVRON = { xs: 16, sm: 18, md: 18, lg: 20 } as const;

/** The closed select: Maker field surface, value or placeholder, and a chevron. */
export function SelectTrigger(props: SelectTriggerProps): JSX.Element {
  const { size, open, display, placeholder, error, readOnly, disabled, active, ...rest } = props;
  return (
    <TriggerButton
      type="button"
      {...rest}
      size={size}
      disabled={disabled}
      aria-expanded={open}
      data-active={active || undefined}
      {...frameState({ error, disabled, readOnly })}
    >
      <TriggerValue data-placeholder={display === null}>{display ?? placeholder}</TriggerValue>
      <TriggerChevron aria-hidden="true">
        <ChevronDownIcon size={CHEVRON[size]} strokeWidth={2} />
      </TriggerChevron>
    </TriggerButton>
  );
}
