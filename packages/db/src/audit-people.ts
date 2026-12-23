/** How many people a file held, as text: every detail of a record is. */
export interface ImportCounts {
  added: string;
  existing: string;
}

export function count(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) {
    throw new Error('audit: expected a count');
  }
  return value;
}

export const importCounts = (given: ImportCounts): ImportCounts => ({
  added: count(given.added),
  existing: count(given.existing),
});
