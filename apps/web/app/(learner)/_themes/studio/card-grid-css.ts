import { CARD_GAP, cardLayouts, pageOf, ROWS, type CardGrid } from './card-grid';

/** Every card has its place on its page. Pages lie on top of each other, so all are one size. */
function placesOf({ columns, perPage }: CardGrid, list: string): string {
  return Array.from({ length: perPage }, (_, index) => {
    const row = Math.floor(index / columns) + 1;
    return `${list}>li:nth-child(${perPage}n+${index + 1}){grid-area:${row}/${(index % columns) + 1}}`;
  }).join('');
}

function rulesOf(grid: CardGrid, first: number, root: string): string {
  const { columns, perPage, hasArrows, widest } = grid;
  const from = pageOf(first, grid) * perPage;
  const list = `${root} [data-list]`;
  return [
    widest === null ? '' : `${root}{max-width:${widest}px}`,
    `${list}{grid-template-columns:repeat(${columns},minmax(0,1fr))}`,
    placesOf(grid, list),
    `${list}>li{visibility:hidden}`,
    `${list}>li:nth-child(n+${from + 1}):nth-child(-n+${from + perPage}){visibility:visible}`,
    hasArrows ? '' : `${root} [data-turn]{display:none}`,
  ].join('');
}

const between = (from: number, until: number | null): string =>
  `(width >= ${from}px)${until === null ? '' : ` and (width < ${until}px)`}`;

/**
 * The grid for every width at once, as container queries. The server knows no size, so the browser
 * picks: the first paint is right, and nothing moves once the page wakes up.
 * Only numbers and the id React made go in, never anything a course holds.
 */
export function cardGridCss(count: number, first: number, id: string): string {
  const root = `[data-cards="${id}"]`;
  // `--card` is the least height of a card: see home.module.css.
  const rows = `${root} [data-list]{grid-template-rows:repeat(${ROWS},minmax(var(--card),auto));gap:${CARD_GAP}px}`;
  const layouts = cardLayouts(count).map(({ key, from, until, grid }) => {
    const words = `${root} [data-words]:not([data-words="${key}"]){display:none}`;
    return `@container cards ${between(from, until)}{${rulesOf(grid, first, root)}${words}}`;
  });
  return rows + layouts.join('');
}
