const grouped = new Intl.NumberFormat('en-US');

/** v14 `.pm-picker-count` text: "1 result", "12 results". */
export function defaultCountText(count: number): string {
  return `${grouped.format(count)} ${count === 1 ? 'result' : 'results'}`;
}
