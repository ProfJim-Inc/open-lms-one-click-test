/** A box-shadow without the spaces after commas, which jsdom drops when it serialises one. */
export function flatShadow(value: string): string {
  return value.replace(/,\s+/g, ',');
}
