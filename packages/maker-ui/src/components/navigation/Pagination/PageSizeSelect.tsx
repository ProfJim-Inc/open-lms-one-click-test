import type { JSX } from 'react';
import { Select } from '../../selects/Select/Select';
import type { PageSizeSlotProps } from './Pagination.types';

/** Default rows-per-page control (v14 `.tfoot select`): a compact Maker Select. */
export function PageSizeSelect({
  value,
  options,
  onChange,
  label,
}: PageSizeSlotProps): JSX.Element {
  const items = options.map((size) => ({ value: String(size), label: String(size) }));
  return (
    <Select
      aria-label={label}
      size="xs"
      options={items}
      value={String(value)}
      onChange={(next) => onChange(Number(next))}
    />
  );
}
