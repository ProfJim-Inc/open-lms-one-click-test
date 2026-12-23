import type { SelectBaseProps } from '../shared/base.types';
import type { SelectOption } from '../shared/option.types';

export interface SearchSelectProps extends SelectBaseProps {
  /** Every option; filtered in the browser by label, description and value. */
  options: readonly SelectOption[];
  /** Selected value (controlled); null for none. */
  value?: string | null;
  /** Initially selected value (uncontrolled). */
  defaultValue?: string | null;
  onChange?: (value: string, option: SelectOption) => void;
  /** Search field name and placeholder stem. Defaults to "Search". */
  searchLabel?: string;
  /** Shown when nothing matches. Defaults to "No matches". */
  emptyText?: string;
  /** Footer count. Defaults to "1 result" / "12 results". */
  countText?: (count: number) => string;
}
