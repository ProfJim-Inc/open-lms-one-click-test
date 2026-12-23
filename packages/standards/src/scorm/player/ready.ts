import { type PlayerEvent } from './answers.js';

type Notify = (event: PlayerEvent) => void;

/**
 * "ready" ends the notice that the content is loading, and so does anything else the player hears.
 * It also ends a notice that nothing is saved, which is right for one from before the session was
 * open. Once saving has said something, that is newer, so "ready" is left out.
 */
export function readyUnlessSaid(notify: Notify): { saving: Notify; ready: () => void } {
  let said = false;
  return {
    saving(event) {
      said = true;
      notify(event);
    },
    ready() {
      if (!said) {
        notify({ event: 'ready' });
      }
    },
  };
}
