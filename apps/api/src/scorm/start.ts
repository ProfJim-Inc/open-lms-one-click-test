import { type RequestListener } from 'node:http';
import { type Database } from '@open-lms/db';
import { type Log } from '../http/request-context.js';
import { s3Settings, s3Store } from '../storage/s3-store.js';
import { createContentApp } from './content/app.js';
import { splitByHost } from './content/by-host.js';
import { loadPlayerScript } from './content/player-script.js';
import { contentSettings, separatesPackages } from './content/settings.js';
import { type ScormContent } from './launch.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface StartedScorm {
  /** What the API needs for SCORM courses, or undefined while they are not set up. */
  scorm: ScormContent | undefined;
  /** Puts the content origin in front of the API. */
  withContent: (api: RequestListener) => RequestListener;
}

const OFF: StartedScorm = { scorm: undefined, withContent: (api) => api };

/**
 * Sets up SCORM courses from the environment. A setting that is missing or wrong leaves them off
 * and the rest of the API running; the line says which one.
 */
export async function startScorm(env: Env, db: Database, log: Log): Promise<StartedScorm> {
  try {
    const settings = contentSettings(env);
    if (!settings) {
      return OFF;
    }
    const storage = s3Settings(env);
    if (!storage) {
      throw new Error('S3_ENDPOINT and S3_BUCKET must be set');
    }
    const store = s3Store(storage);
    const player = await loadPlayerScript();
    const content = createContentApp({ db, store, settings, player, log });
    const apart = separatesPackages(settings);
    log({ level: 'info', msg: 'scorm courses on', contentOrigin: settings.origin, apart });
    return {
      scorm: { store, settings },
      withContent: (api) => splitByHost(settings, content, api),
    };
  } catch (err) {
    log({ level: 'error', msg: 'scorm courses off', error: (err as Error).message });
    return OFF;
  }
}
