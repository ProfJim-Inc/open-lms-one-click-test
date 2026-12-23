import type { JSX } from 'react';
import { SizeChoice, SizeOption } from './Pagination.styles';
import type { PageSizeSlotProps } from './Pagination.types';

/** Alternative rows-per-page control for `pageSizeSlot`: a compact segmented row of toggle buttons. */
export function PageSizeChoice({
  value,
  options,
  onChange,
  label,
}: PageSizeSlotProps): JSX.Element {
  return (
    <SizeChoice role="group" aria-label={label}>
      {options.map((size) => (
        <SizeOption
          key={size}
          type="button"
          aria-pressed={size === value}
          onClick={() => (size === value ? undefined : onChange(size))}
        >
          {size}
        </SizeOption>
      ))}
    </SizeChoice>
  );
}
