import { type PlayerEvent } from './answers.js';
import { contentApi, type PlayerSession } from './content-api.js';
import { openSession, type SessionAnswer } from './open-session.js';
import { readyUnlessSaid } from './ready.js';
import { type Answer, Sender } from './sender.js';
import { untilShown } from './until-shown.js';

// The page the player opens in its frame. It is at `/s/<token>/`, so every address below is
// relative to the launch, and the content runs in a frame inside it.

const SAVE_EVERY = 30_000;
const here = new URL('./', location.href);
const lmsOrigin = document.documentElement.dataset.webOrigin ?? '';

function notify(event: PlayerEvent): void {
  window.parent.postMessage({ source: 'open-lms-scorm', ...event }, lmsOrigin);
}

interface Body {
  applied?: number;
  finished?: boolean;
  error?: { code?: string };
}

async function post(body: string, { leaving }: { leaving: boolean }): Promise<Answer> {
  const answer = await fetch(new URL('commit', here), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    keepalive: leaving,
  });
  const { applied, finished, error } = (await answer.json()) as Body;
  return { status: answer.status, code: error?.code, applied, finished };
}

function show(session: PlayerSession): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.title = 'Course content';
  // `unload`: a course's last save, which Chromium only lets it make when every page around it agrees.
  frame.allow = 'fullscreen; autoplay; unload *';
  frame.src = new URL(`f/${session.launchHref}`, here).href;
  Object.assign(document.body.style, { margin: '0' });
  Object.assign(frame.style, { position: 'fixed', inset: '0', width: '100%', height: '100%' });
  frame.style.border = '0';
  document.body.append(frame);
  return frame;
}

function saveOnTheWayOut(sender: Sender): void {
  setInterval(() => void sender.flush(), SAVE_EVERY);
  window.addEventListener('pagehide', () => sender.leave(true));
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      sender.comeBack();
    }
  });
  // A phone may never say more than this before it drops the page.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      sender.leave(false);
    }
  });
}

async function ask(): Promise<SessionAnswer> {
  const answer = await fetch(new URL('session', here), { method: 'POST' });
  const body = (await answer.json()) as Body & PlayerSession;
  return answer.ok
    ? { status: answer.status, session: body }
    : { status: answer.status, code: body.error?.code };
}

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

async function start(): Promise<void> {
  const session = await openSession({ ask, notify, wait });
  if (!session) {
    return;
  }
  const { saving, ready } = readyUnlessSaid(notify);
  const sender = new Sender({ page: session.page, post, notify: saving, wait });
  const { name, api } = contentApi(session, sender);
  Object.assign(window, { [name]: api });
  saveOnTheWayOut(sender);
  await untilShown(show(session), wait);
  ready();
}

start().catch(() => notify({ event: 'stopped', reason: 'refused' }));
