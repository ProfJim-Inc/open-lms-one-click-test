import { openTabChannel, takeOver } from './takeover';

const later = (run: () => void, ms: number): (() => void) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

/** Launches once a tab that still has the same thing open has let it save. */
export async function launchAlone<T>(at: string, launch: () => Promise<T>): Promise<T> {
  const channel = openTabChannel(at);
  if (channel !== null) {
    await takeOver(channel, later);
    channel.close();
  }
  return launch();
}
