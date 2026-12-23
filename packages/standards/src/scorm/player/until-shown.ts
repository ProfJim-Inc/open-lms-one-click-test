const LOOK_EVERY = 100;

/** The part of a frame that says what is in it. */
export interface Shows {
  readonly contentDocument: { readonly URL: string; readonly readyState: string } | null;
}

/** A new frame holds an empty page until its own arrives. One that cannot be read has arrived. */
const isShown = ({ contentDocument: page }: Shows): boolean =>
  page === null || (page.URL !== 'about:blank' && page.readyState !== 'loading');

/**
 * Waits until the content's page is in its frame. Not for the frame's `load`: that waits for every
 * picture and video too, and for ever for a file that never answers, with the lesson in plain view.
 */
export async function untilShown(
  frame: Shows,
  wait: (milliseconds: number) => Promise<void>,
): Promise<void> {
  while (!isShown(frame)) {
    await wait(LOOK_EVERY);
  }
}
