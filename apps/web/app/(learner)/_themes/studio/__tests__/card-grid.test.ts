import { describe, expect, it } from 'vitest';
import { cardGrid, cardLayouts, pageOf, ROWS } from '../card-grid';

const PHONE = 328;
const LAPTOP = 988;

describe('cardGrid', () => {
  it.each([
    // count, width for the cards, columns, pages, arrows
    [0, PHONE, 2, 1, false],
    [1, PHONE, 2, 1, false],
    [3, PHONE, 2, 1, false],
    [4, PHONE, 2, 1, false],
    [5, PHONE, 2, 2, true],
    [20, PHONE, 2, 5, true],
    [2, 280, 1, 1, false],
    [5, 280, 1, 3, true],
    [3, 615, 2, 1, false],
    [6, 615, 3, 1, false],
    [7, 615, 3, 2, true],
    [1, LAPTOP, 2, 1, false],
    [4, LAPTOP, 2, 1, false],
    [5, LAPTOP, 3, 1, false],
    [8, LAPTOP, 4, 1, false],
    [10, LAPTOP, 5, 1, false],
    [11, LAPTOP, 5, 2, true],
    [21, LAPTOP, 5, 3, true],
    [11, 1548, 5, 2, true],
  ])('%i cards in %i px: %i columns, %i pages, arrows %s', (...row) => {
    const [count, width, columns, pages, hasArrows] = row;
    const perPage = columns * ROWS;
    expect(cardGrid(count, width)).toMatchObject({ columns, perPage, pages, hasArrows });
  });

  it('is two rows of a page at every width, and holds every card', () => {
    for (let count = 0; count <= 40; count += 1) {
      for (const { key, grid } of cardLayouts(count)) {
        const { columns, perPage, pages } = grid;
        expect(perPage / columns, `${count} in ${key}`).toBe(2);
        expect(pages * perPage, `${count} in ${key}`).toBeGreaterThanOrEqual(count);
      }
    }
  });

  it('lets the cards grow only so far, but lets them fill a phone', () => {
    expect(cardGrid(2, LAPTOP).widest).toBe(612);
    expect(cardGrid(2, PHONE).widest).toBeNull();
  });

  it('finds the page of a card, also after the window changed', () => {
    expect(pageOf(10, cardGrid(20, LAPTOP))).toBe(1);
    expect(pageOf(10, cardGrid(20, PHONE))).toBe(2);
  });
});
