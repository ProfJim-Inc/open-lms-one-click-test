import { createScorm12Api } from '../v12/runtime/api.js';
import { type Scorm12AttemptState, type Scorm12LaunchSettings } from '../v12/runtime/types.js';
import { createScorm2004Api } from '../v2004/runtime/api.js';
import {
  type Scorm2004AttemptState,
  type Scorm2004LaunchSettings,
} from '../v2004/runtime/types.js';
import { bytesOf } from './queue.js';
import { type Sender } from './sender.js';

/** A session as the server gives it to the page. */
export interface PlayerSession {
  settings: { scormVersion: '1.2' | '2004' } & Record<string, unknown>;
  learner: { id: string; name: string };
  stored: unknown;
  /** Which opening of the launch's page this is. Every commit carries it. */
  page: number;
  finished: boolean;
  launchHref: string;
  /** The most data one attempt may keep, as JSON. */
  maxStateBytes: number;
}

/** The object SCORM content looks for in the windows above it, and the name it looks for. */
export interface ContentApi {
  name: 'API' | 'API_1484_11';
  api: object;
}

type Keeps = Pick<Sender, 'add' | 'commit' | 'hold'>;

function settingsFor<T>({ settings, learner }: PlayerSession): T {
  const { scormVersion: _version, ...item } = settings;
  return { ...item, learnerId: learner.id, learnerName: learner.name } as T;
}

type Call = (...args: unknown[]) => string;

// The server refuses a longer one whole. The library keeps less than this of any element, so
// what is cut here was cut by it already.
const MAX_VALUE_LENGTH = 90_000;

/** Keeps every value the library took, for the server to run through the same rules. */
const keeping = (set: Call, sender: Keeps): Call => {
  return (element, value) => {
    const answer = set(element, value);
    if (answer === 'true') {
      sender.add({ element: String(element), value: String(value).slice(0, MAX_VALUE_LENGTH) });
    }
    return answer;
  };
};

/** Hands a commit on, or throws, which the library turns into the standard's error for content. */
function save({ maxStateBytes }: PlayerSession, sender: Keeps, state: unknown, finish: boolean) {
  if (bytesOf(JSON.stringify(state)) > maxStateBytes) {
    sender.hold();
    throw new Error(`the course keeps more than the ${maxStateBytes} bytes this LMS stores`);
  }
  sender.commit(finish);
}

function scorm12(session: PlayerSession, sender: Keeps): ContentApi {
  const {
    phase: _phase,
    snapshot: _snapshot,
    ...api
  } = createScorm12Api({
    settings: settingsFor<Scorm12LaunchSettings>(session),
    stored: session.stored as Scorm12AttemptState | null,
    onCommit: (state, { finished }) => save(session, sender, state, finished),
  });
  const set = api.LMSSetValue as Call;
  return { name: 'API', api: { ...api, LMSSetValue: keeping(set, sender) } };
}

function scorm2004(session: PlayerSession, sender: Keeps): ContentApi {
  const {
    phase: _phase,
    snapshot: _snapshot,
    ...api
  } = createScorm2004Api({
    settings: settingsFor<Scorm2004LaunchSettings>(session),
    stored: session.stored as Scorm2004AttemptState | null,
    onCommit: (state, { terminated }) => save(session, sender, state, terminated),
  });
  const set = api.SetValue as Call;
  return { name: 'API_1484_11', api: { ...api, SetValue: keeping(set, sender) } };
}

export const contentApi = (session: PlayerSession, sender: Keeps): ContentApi =>
  session.settings.scormVersion === '1.2' ? scorm12(session, sender) : scorm2004(session, sender);
