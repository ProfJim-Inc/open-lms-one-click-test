import type { SelectBaseProps } from '../shared/base.types';
import type { SelectOption } from '../shared/option.types';

export interface SelectProps extends SelectBaseProps {
  /** A short list; use SearchSelect past about 12 options. */
  options: readonly SelectOption[];
  /** Selected value (controlled); null for none. */
  value?: string | null;
  /** Initially selected value (uncontrolled). */
  defaultValue?: string | null;
  onChange?: (value: string, option: SelectOption) => void;
}
