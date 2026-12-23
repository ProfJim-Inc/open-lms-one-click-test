import { vi } from 'vitest';

/** Stubs ResizeObserver so measured elements report `width` × `height` (jsdom has none). */
export function stubResizeObserver(width = 600, height = 240): void {
  class FakeResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      Object.defineProperty(target, 'clientWidth', { configurable: true, value: width });
      const entry = { target, contentRect: { width, height } } as ResizeObserverEntry;
      this.callback([entry], this as unknown as ResizeObserver);
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
}
