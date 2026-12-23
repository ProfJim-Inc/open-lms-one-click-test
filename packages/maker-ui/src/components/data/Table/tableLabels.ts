/** Every string Table renders itself; pass a partial set to translate. */
export interface TableLabels {
  /** Name of the select-all checkbox. */
  selectAll: string;
  /** Hidden header of the row-actions column. */
  actions: string;
  /** The error state's retry button. */
  retry: string;
}

export const defaultTableLabels: TableLabels = {
  selectAll: 'Select all rows',
  actions: 'Actions',
  retry: 'Retry',
};
