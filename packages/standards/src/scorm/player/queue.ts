/** One `SetValue` the content made and the library accepted. */
export interface SetCall {
  element: string;
  value: string;
}

export interface Chunk {
  /** The place of the first call, counted over the whole session. */
  from: number;
  calls: SetCall[];
  /** Whether nothing is left after it. */
  last: boolean;
}

const MAX_CALLS = 4000;
const encoder = new TextEncoder();

export const bytesOf = (text: string): number => encoder.encode(text).length;

const sizeOf = (call: SetCall): number => bytesOf(JSON.stringify(call)) + 1;

/** The session's calls the server has not confirmed yet. None is dropped before it has. */
export class CallQueue {
  private readonly calls: SetCall[] = [];

  private confirmed = 0;

  // Counted over the whole session, as `confirmed` is.
  private committed = 0;
  private sendable = Infinity;

  add(call: SetCall): void {
    this.calls.push(call);
  }

  /** The content committed what it has set so far, and the page let it: all of it may be sent. */
  commit(): void {
    this.committed = this.confirmed + this.calls.length;
    this.sendable = Infinity;
  }

  /** Sends nothing after the last commit until there is another. */
  hold(): void {
    this.sendable = this.committed;
  }

  /** What was sent is too much. Leaves out more of it, or answers false when there is no less. */
  narrow(): boolean {
    if (this.size === 0) {
      return false;
    }
    const sent = this.confirmed + this.size;
    const less = this.committed > this.confirmed && sent > this.committed;
    this.sendable = less ? this.committed : this.confirmed;
    return true;
  }

  /** How many calls wait to be sent. */
  get size(): number {
    return Math.min(this.calls.length, Math.max(0, this.sendable - this.confirmed));
  }

  /** As many of the oldest calls as fit in `maxBytes`. */
  next(maxBytes: number): Chunk {
    let bytes = 0;
    let count = 0;
    while (count < Math.min(this.size, MAX_CALLS)) {
      bytes += sizeOf(this.calls[count]);
      if (bytes > maxBytes) {
        break;
      }
      count += 1;
    }
    return {
      from: this.confirmed,
      calls: this.calls.slice(0, count),
      last: count === this.size,
    };
  }

  /** The server has the first `applied` calls of the session. Late answers change nothing. */
  confirm(applied: number): void {
    const count = applied - this.confirmed;
    if (count > 0) {
      this.calls.splice(0, count);
      this.confirmed = applied;
    }
  }
}
