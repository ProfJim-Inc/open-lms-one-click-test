import { describe, expect, it, vi } from 'vitest';
import { defaultPictureOf, pictureOf } from '../picture';

vi.mock('../defaults', () => ({
  DEFAULT_PICTURES: ['/one.webp', '/two.webp', '/three.webp', '/four.webp', '/five.webp'],
}));

const OWN = 'https://images.example.org/price.webp';
const FIVE = 5;
const TOPICS = ['Fire safety', 'Giving feedback', 'Discovery calls', 'Expense rules', 'First week'];
/** A library as people name one: a few topics, each in many numbered parts. */
const LIBRARY = TOPICS.flatMap((topic) =>
  Array.from({ length: 200 }, (_unused, part) => `${topic}, part ${part + 1}`),
);

function sharesOf(titles: readonly string[]): number[] {
  const counts = new Map<string, number>();
  for (const title of titles) {
    const picture = defaultPictureOf(title);
    counts.set(picture, (counts.get(picture) ?? 0) + 1);
  }
  return [...counts.values()].map((count) => count / titles.length);
}

describe('the picture of a course', () => {
  it('is its own when it has one', () => {
    expect(pictureOf({ title: 'Handling price objections', thumbnailUrl: OWN })).toBe(OWN);
  });

  it('is one of the five default pictures when it has none', () => {
    const picture = pictureOf({ title: 'Handling price objections', thumbnailUrl: null });
    expect(picture).toMatch(/^\/(one|two|three|four|five)\.webp$/);
  });
});

describe('the default picture of a course', () => {
  it('is the same every time for the same name', () => {
    const first = defaultPictureOf('Handling price objections');
    expect(defaultPictureOf('Handling price objections')).toBe(first);
  });

  it('does not change with capitals or with spaces around the name', () => {
    expect(defaultPictureOf('  HANDLING Price Objections ')).toBe(
      defaultPictureOf('handling price objections'),
    );
  });

  it('is a picture even for a name not typed yet', () => {
    expect(defaultPictureOf('')).toMatch(/\.webp$/);
  });

  it('uses all five across a library', () => {
    expect(sharesOf(LIBRARY)).toHaveLength(FIVE);
  });

  // An even spread gives each picture a fifth. The floor and ceiling leave room for chance.
  it('gives each of the five between 15% and 25% of a library of 1,000 courses', () => {
    const shares = sharesOf(LIBRARY);
    console.info(`default picture shares over ${LIBRARY.length} names: ${shares.join(', ')}`);
    expect(Math.min(...shares)).toBeGreaterThanOrEqual(0.15);
    expect(Math.max(...shares)).toBeLessThanOrEqual(0.25);
  });

  it('gives names that differ by one number different pictures more often than not', () => {
    const pairs = LIBRARY.slice(1).filter(
      (title, index) => defaultPictureOf(title) !== defaultPictureOf(LIBRARY[index] ?? ''),
    );
    expect(pairs.length / LIBRARY.length).toBeGreaterThan(0.6);
  });
});
