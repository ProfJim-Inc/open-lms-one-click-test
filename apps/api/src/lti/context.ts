import { type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type InstallMode } from '../modules/context/build-context-packet.js';
import { platformKeyStore, type PlatformKeyStore } from './platform-keys.js';
import { type LtiSettings, type LtiSettingsResult } from './settings.js';
import { toolFetch, type Fetch } from './tool-fetch.js';
import { toolKeys, type ToolKeys } from './tool-keys.js';

/** Allows a call for `key`, or says it is over its allowance. */
export type Limiter = (key: string) => boolean;

/**
 * A fixed window per key, kept in this process: a token is asked for about once an hour, so a
 * tool asking far more often is broken or abused, and a few more across processes do no harm.
 */
export function windowLimiter(limit: number, windowMs: number, now = Date.now): Limiter {
  const windows = new Map<string, { count: number; endsAt: number }>();
  return (key) => {
    const at = now();
    if (windows.size > 10_000) {
      for (const [name, window] of windows) {
        if (window.endsAt <= at) {
          windows.delete(name);
        }
      }
    }
    const window = windows.get(key);
    if (!window || window.endsAt <= at) {
      windows.set(key, { count: 1, endsAt: at + windowMs });
      return true;
    }
    window.count += 1;
    return window.count <= limit;
  };
}

export interface LtiContext {
  db: () => Database;
  settings: LtiSettings;
  keys: PlatformKeyStore;
  /** The one way a request leaves for a tool's address. */
  toolFetch: Fetch;
  toolKeys: ToolKeys;
  tokenLimit: Limiter;
  checkLimit: Limiter;
  installMode: InstallMode;
  log: Log;
}

export interface LtiOptions {
  settings: LtiSettingsResult;
  installMode: InstallMode;
  /** For tests: the tools' addresses are called with this. */
  fetch?: Fetch;
}

const TOKENS_PER_MINUTE = 30;
const CHECKS_PER_MINUTE = 10;
const MINUTE_MS = 60_000;

function contextOf(
  db: () => Database,
  settings: LtiSettings,
  options: LtiOptions,
  log: Log,
): LtiContext {
  const fetchTool = options.fetch ?? toolFetch({ allowThisMachine: settings.allowHttpTools });
  return {
    db,
    settings,
    keys: platformKeyStore(db, settings.keyEncryptionKeys),
    toolFetch: fetchTool,
    toolKeys: toolKeys(fetchTool),
    tokenLimit: windowLimiter(TOKENS_PER_MINUTE, MINUTE_MS),
    checkLimit: windowLimiter(CHECKS_PER_MINUTE, MINUTE_MS),
    installMode: options.installMode,
    log,
  };
}

/** The LTI context, made once; every LTI request answers 503 while the settings are missing. */
export function ltiContext(db: () => Database, options: LtiOptions, log: Log): () => LtiContext {
  const { settings } = options;
  const ready = settings.ok ? contextOf(db, settings.settings, options, log) : undefined;
  return () => {
    if (!ready) {
      throw new ApiError('lti_unavailable', 'LTI is not set up on this install');
    }
    return ready;
  };
}
