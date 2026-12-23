import { afterEach, describe, expect, it } from 'vitest';
import { isTopLayer, pushLayer, removeLayer } from '../overlayStack';

afterEach(() => {
  ['a', 'b', 'c'].forEach(removeLayer);
});

describe('overlayStack', () => {
  it('treats the last pushed layer as the top', () => {
    pushLayer('a');
    pushLayer('b');
    expect(isTopLayer('b')).toBe(true);
    expect(isTopLayer('a')).toBe(false);
  });

  it('hands the top back when the top layer is removed', () => {
    pushLayer('a');
    pushLayer('b');
    removeLayer('b');
    expect(isTopLayer('a')).toBe(true);
  });

  it('keeps order when a lower layer leaves first', () => {
    pushLayer('a');
    pushLayer('b');
    pushLayer('c');
    removeLayer('b');
    expect(isTopLayer('c')).toBe(true);
    removeLayer('c');
    expect(isTopLayer('a')).toBe(true);
  });

  it('does not duplicate a layer pushed twice', () => {
    pushLayer('a');
    pushLayer('b');
    pushLayer('a');
    expect(isTopLayer('a')).toBe(true);
    removeLayer('a');
    expect(isTopLayer('b')).toBe(true);
  });

  it('knows no unregistered layer as top', () => {
    expect(isTopLayer('zzz')).toBe(false);
  });
});
