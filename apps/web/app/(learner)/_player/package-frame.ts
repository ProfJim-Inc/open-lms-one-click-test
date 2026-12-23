import { ScormPlayerMessage } from '@open-lms/contracts';

const EMPTY = 'about:blank';
const EMPTY_WITHIN_MS = 1500;
// The content's last save leaves as its page goes; the next launch must not overtake it.
const SAVE_WITHIN_MS = 1000;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Hears what the SCORM player says from inside the frame. Any page can post a message here, so
 * only the frame's own window on its own origin counts, and even that is only a hint.
 */
export function hearFrame(
  frame: HTMLIFrameElement,
  hear: (message: ScormPlayerMessage) => void,
): () => void {
  const { origin } = new URL(frame.src);
  const onMessage = ({ data, origin: from, source }: MessageEvent<unknown>): void => {
    if (from !== origin || source === null || source !== frame.contentWindow) {
      return;
    }
    const message = ScormPlayerMessage.safeParse(data);
    if (message.success) {
      hear(message.data);
    }
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}

/**
 * Sends the frame to an empty page and gives its content time to save. Taking the frame away at
 * once would not do: browsers need not tell a page that its frame was removed.
 */
export async function emptyFrame(frame: HTMLIFrameElement): Promise<void> {
  const gone = new Promise<void>((resolve) => {
    frame.addEventListener('load', () => resolve(), { once: true });
  });
  // `replace` adds nothing to the history, so Back still leaves the course.
  frame.contentWindow?.location.replace(EMPTY);
  await Promise.race([gone, wait(EMPTY_WITHIN_MS)]);
  await wait(SAVE_WITHIN_MS);
}
