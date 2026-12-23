// Packages the mock API plays: a small page in place of a course's real content. Like the real
// one it saves by itself, under the address its launch gave, and a SCORM one tells the page
// around it how it is doing. Nothing it does goes through the web app.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MockEnrolment } from './courses.ts';
import { launchedAs } from './sessions.ts';

const ADDRESS = /^\/__packages\/([0-9a-f-]{36})\/(scorm|cmi5|save)$/;

// Runs in the content's page, so it is plain script. "Read on" is kept until the next save.
const SCRIPT = `
  const { reports, start } = document.body.dataset;
  const STOPPED = { launch_superseded: 'superseded', not_enrolled: 'not_allowed', not_found: 'not_allowed' };
  let progress = Number(start);
  let saved = progress;
  const say = (message) => {
    if (reports === 'yes') parent.postMessage({ source: 'open-lms-scorm', ...message }, '*');
  };
  const show = () => {
    document.querySelector('output').textContent = 'Page ' + (Math.round(progress * 10) + 1) + ' of 11';
  };
  async function save(finish, leaving) {
    const body = JSON.stringify({ progress, finish });
    const sent = progress;
    const answer = await fetch('save', { method: 'POST', body, keepalive: leaving }).catch(() => null);
    if (answer === null || answer.status >= 500) {
      say({ event: 'stopped', reason: 'offline' });
      setTimeout(() => save(finish, false), 500);
      return;
    }
    if (!answer.ok) {
      const { error } = await answer.json();
      say({ event: 'stopped', reason: STOPPED[error.code] ?? 'refused' });
      return;
    }
    saved = sent;
    say({ event: finish ? 'finished' : 'saved' });
  }
  const turn = () => { progress = Math.min(1, Math.round(progress * 10 + 1) / 10); show(); };
  document.querySelector('#read').onclick = turn;
  document.querySelector('#save').onclick = () => { turn(); save(false, false); };
  document.querySelector('#finish').onclick = () => { progress = 1; show(); save(true, false); };
  // Not pagehide: plenty of real courses know only this one, and browsers block it by default.
  addEventListener('unload', () => { if (saved !== progress) save(false, true); });
  show();
  say({ event: 'ready' });
`;

const STYLE = `
  body { margin: 0; font: 16px/1.5 system-ui; color: #1c1c1c; background: #fff }
  main { padding: 16px; display: grid; gap: 12px; justify-items: start }
  h1 { margin: 0; font-size: 22px } p { margin: 0 }
  button { min-height: 44px; min-width: 44px; padding: 0 16px; font: inherit }
`;

const page = ({ course, attempt }: MockEnrolment, reports: boolean): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${course.title}</title>` +
  `<meta name="viewport" content="width=device-width"><style>${STYLE}</style></head>` +
  `<body data-reports="${reports ? 'yes' : 'no'}" data-start="${attempt?.progress ?? 0}"><main>` +
  `<h1>The lesson itself</h1><p>Stands in for the content of a package.</p><output></output>` +
  `<button id="read">Read on</button><button id="save">Read on and save</button>` +
  `<button id="finish">Finish the lesson</button></main><script>${SCRIPT}</script></body></html>`;

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const refuse = (res: ServerResponse, status: number, code: string): void =>
  send(res, status, { error: { code } });

interface Work {
  progress: number;
  finish: boolean;
}

function keep(enrolment: MockEnrolment, { progress, finish }: Work): void {
  const now = new Date().toISOString();
  const { attempt } = enrolment;
  if (attempt === null) {
    return;
  }
  attempt.lastActivityAt = now;
  attempt.progress = Math.max(attempt.progress, progress);
  if (finish) {
    attempt.completedAt ??= now;
    enrolment.completedAt ??= now;
  }
}

async function save(req: IncomingMessage, res: ServerResponse, launchId: string): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const found = launchedAs(launchId);
  if (found === null) {
    refuse(res, 409, 'launch_superseded');
  } else if (found.session.failSaves > 0) {
    found.session.failSaves -= 1;
    refuse(res, 500, 'internal');
  } else if (found.enrolment.removed) {
    refuse(res, 403, 'not_enrolled');
  } else {
    keep(found.enrolment, JSON.parse(Buffer.concat(chunks).toString('utf8')) as Work);
    send(res, 200, { ok: true });
  }
}

/** Answers what a launched package asks for. False when the address is not one of its. */
export function answerPackage(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const [, launchId, what] = ADDRESS.exec(url.pathname) ?? [];
  if (launchId === undefined) {
    return false;
  }
  if (what === 'save') {
    void save(req, res, launchId);
    return true;
  }
  const found = launchedAs(launchId);
  if (found === null) {
    refuse(res, 404, 'not_found');
    return true;
  }
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'permissions-policy': 'unload=*',
  });
  res.end(page(found.enrolment, what === 'scorm'));
  return true;
}
