/** The space between two cards, in px like every size here. The style sheet gets them from here too. */
export const CARD_GAP = 12;
/** Two of these fit beside each other on a phone of 360. */
const SMALLEST_CARD = 156;
const LARGEST_CARD = 300;
const MOST_COLUMNS = 5;
/** Up to so many in a row, as on a phone, the cards take the whole width. */
const NARROW_COLUMNS = 2;
/** The cards always lie in two rows. With few of them the second one keeps its place. */
export const ROWS = 2;

export interface CardGrid {
  columns: number;
  perPage: number;
  pages: number;
  hasArrows: boolean;
  /** How wide the cards together may get, or null where they take all there is. */
  widest: number | null;
}

export interface CardLayout {
  key: string;
  /** The widths of the space for the cards it is for. */
  from: number;
  until: number | null;
  grid: CardGrid;
}

const across = (columns: number, card: number): number => columns * card + (columns - 1) * CARD_GAP;

/** The widths from which one more column fits, narrowest first. Between two, nothing changes. */
const GRID_WIDTHS: readonly number[] = Array.from({ length: MOST_COLUMNS }, (_, index) =>
  index === 0 ? 0 : across(index + 1, SMALLEST_CARD),
);

/** Two rows of what fits. More cards than that turn over; fewer make the rows as even as can be. */
function gridOf(count: number, fits: number): CardGrid {
  const pages = Math.max(1, Math.ceil(count / (fits * ROWS)));
  const hasArrows = pages > 1;
  const fewest = Math.min(fits, NARROW_COLUMNS);
  const columns = hasArrows ? fits : Math.max(fewest, Math.ceil(count / ROWS));
  const widest = fits <= NARROW_COLUMNS ? null : across(columns, LARGEST_CARD);
  return { columns, perPage: columns * ROWS, pages, hasArrows, widest };
}

/** Every way these cards can lie. At any width exactly one of them is right. */
export const cardLayouts = (count: number): CardLayout[] =>
  GRID_WIDTHS.map((from, index) => ({
    key: `${index + 1}`,
    from,
    until: GRID_WIDTHS[index + 1] ?? null,
    grid: gridOf(count, index + 1),
  }));

/** The grid where the cards have this width. */
export function cardGrid(count: number, width: number): CardGrid {
  const fits = GRID_WIDTHS.filter((from) => width >= from).length;
  return gridOf(count, Math.max(1, fits));
}

/** The page, from 0, that holds this card. */
export const pageOf = (card: number, { perPage }: CardGrid): number => Math.floor(card / perPage);
