import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoursePicture } from '../CoursePicture';
import { defaultPictureOf } from '../picture';

vi.mock('../defaults', () => ({
  DEFAULT_PICTURES: ['/one.webp', '/two.webp', '/three.webp', '/four.webp', '/five.webp'],
}));

const TITLE = 'Handling price objections';
const OWN = 'https://images.example.org/price.webp';
const OTHER = 'https://images.example.org/other.webp';

/** Stands in for the browser's picture loader, which jsdom does not have. */
class Loader {
  static made: Loader[] = [];
  onerror: (() => void) | null = null;
  src = '';

  constructor() {
    Loader.made.push(this);
  }

  /** What the browser does when the address answers with no picture. */
  fail(): void {
    act(() => this.onerror?.());
  }
}

const show = (thumbnailUrl: string | null) =>
  render(<CoursePicture course={{ title: TITLE, thumbnailUrl }} />);
const drawn = (container: HTMLElement) => container.querySelector('img');

beforeEach(() => {
  Loader.made = [];
  vi.stubGlobal('Image', Loader);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the picture drawn for a course', () => {
  it('is its own, as decoration with no words', () => {
    const picture = drawn(show(OWN).container);
    expect(picture?.getAttribute('src')).toBe(OWN);
    expect(picture?.getAttribute('alt')).toBe('');
  });

  it('is the default one of its name when it has none, with nothing else asked for', () => {
    const picture = drawn(show(null).container);
    expect(picture?.getAttribute('src')).toBe(defaultPictureOf(TITLE));
    expect(Loader.made).toEqual([]);
  });

  it('becomes the default one when its own cannot be loaded', () => {
    const { container } = show(OWN);

    Loader.made[0]?.fail();

    expect(Loader.made.map((loader) => loader.src)).toEqual([OWN]);
    expect(drawn(container)?.getAttribute('src')).toBe(defaultPictureOf(TITLE));
  });

  it('is tried again when the course is given another one', () => {
    const { container, rerender } = show(OWN);
    Loader.made[0]?.fail();

    rerender(<CoursePicture course={{ title: TITLE, thumbnailUrl: OTHER }} />);

    expect(drawn(container)?.getAttribute('src')).toBe(OTHER);
  });

  it('is no longer listened for once it is off the page', () => {
    const { unmount } = show(OWN);
    unmount();
    expect(Loader.made[0]?.onerror).toBeNull();
  });
});
