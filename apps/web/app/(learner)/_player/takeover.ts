/**
 * Two tabs on one course. A launch tells the server a new player counts from here, so a tab that
 * is still playing must save its time first. The tab about to launch says so; a playing tab
 * pauses, saves and lets go; then the launch goes ahead.
 */

export type TabMessageType = 'taking' | 'busy' | 'released';

export interface TabMessage {
  type: TabMessageType;
  from: string;
}

export interface TabChannel {
  /** This tab's own name on the channel. */
  tab: string;
  post(type: TabMessageType): void;
  /** Hears the other tabs; the answer stops listening. */
  listen(handler: (message: TabMessage) => void): () => void;
}

type Later = (run: () => void, ms: number) => () => void;

// Another tab answers within a few milliseconds; nobody answering means nobody is playing.
const BUSY_WAIT_MS = 250;
// One that answered is alive and saving. Its request gives up after 12 seconds, so wait that out:
// a save that arrives after the next launch is refused.
const RELEASE_WAIT_MS = 12_500;

/** Resolves once no other tab is playing this course, or once a slow save must have given up. */
export function takeOver(channel: TabChannel, later: Later): Promise<void> {
  return new Promise((resolve) => {
    let cancel = later(() => finish(), BUSY_WAIT_MS);
    const stop = channel.listen(({ type }) => {
      if (type === 'released') {
        finish();
      } else if (type === 'busy') {
        cancel();
        cancel = later(() => finish(), RELEASE_WAIT_MS);
      }
    });
    function finish(): void {
      cancel();
      stop();
      resolve();
    }
    channel.post('taking');
  });
}

/** For a tab with a live player: `release` pauses it and saves. The answer stops guarding. */
export function guardPlayback(channel: TabChannel, release: () => Promise<void>): () => void {
  return channel.listen(({ type }) => {
    if (type !== 'taking') {
      return;
    }
    channel.post('busy');
    void release()
      .catch(() => undefined)
      .then(() => channel.post('released'));
  });
}

const tabName = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** The channel of one course, or one item, across this browser's tabs; null where it has none. */
export function openTabChannel(at: string): (TabChannel & { close(): void }) | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  const channel = new BroadcastChannel(`course-${at}`);
  const tab = tabName();
  return {
    tab,
    post: (type) => channel.postMessage({ type, from: tab } satisfies TabMessage),
    listen(handler) {
      const hear = (event: MessageEvent<TabMessage>) => handler(event.data);
      channel.addEventListener('message', hear);
      return () => channel.removeEventListener('message', hear);
    },
    close: () => channel.close(),
  };
}
