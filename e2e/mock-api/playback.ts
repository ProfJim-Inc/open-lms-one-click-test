// Uploaded videos, answered the way the real API answers them: an address that works for a while,
// and only while the learner may watch that very file.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Playback } from '@open-lms/contracts';
import type { MockEnrolment } from './courses.ts';
import { sendFile } from './media.ts';
import type { Session } from './sessions.ts';

const CLIP = readFileSync(new URL('clip.webm', import.meta.url));
const ADDRESS = /^\/media\/videos\/([\w-]+)$/;

interface Grant {
  found: MockEnrolment;
  videoId: string;
  endsAt: number;
}
const grants = new Map<string, Grant>();

const fileOf = ({ course }: MockEnrolment) =>
  course.content?.kind === 'video' ? course.content.file : null;

/** Null for a course that plays no uploaded file. Another file than before starts from 0. */
export function playbackOf(session: Session, found: MockEnrolment): Playback | null {
  const file = fileOf(found);
  if (file === null) {
    return null;
  }
  const { attempt } = found;
  if (attempt !== null) {
    attempt.positionSeconds = attempt.videoId === file.videoId ? attempt.positionSeconds : 0;
    attempt.videoId = file.videoId;
  }
  const token = randomUUID();
  const endsAt = Date.now() + session.playbackSeconds * 1000;
  grants.set(token, { found, videoId: file.videoId, endsAt });
  return {
    url: `/media/videos/${token}`,
    expiresAt: new Date(endsAt).toISOString(),
    expiresInSeconds: session.playbackSeconds,
    contentType: file.contentType,
    videoId: file.videoId,
  };
}

function mayPlay(grant: Grant | undefined): boolean {
  if (grant === undefined || grant.endsAt <= Date.now()) {
    return false;
  }
  const { found, videoId } = grant;
  return !found.removed && found.course.published && fileOf(found)?.videoId === videoId;
}

/** Answers the address of an uploaded video. False when it is not one. */
export function answerUploaded(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  const token = ADDRESS.exec(url.pathname)?.[1];
  if (token === undefined) {
    return false;
  }
  if (mayPlay(grants.get(token))) {
    sendFile(req, res, CLIP, 'video/webm');
  } else {
    res.writeHead(403, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({ error: { code: 'playback_expired', message: 'mock', requestId: '' } }),
    );
  }
  return true;
}
