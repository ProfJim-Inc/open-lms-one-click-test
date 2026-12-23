import { vi } from 'vitest';

/** Stubs PointerEvent as a MouseEvent with a pointer id, so pointer handlers see button and clientX (jsdom has none). */
export function stubPointerEvent(): void {
  class FakePointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  vi.stubGlobal('PointerEvent', FakePointerEvent);
}
