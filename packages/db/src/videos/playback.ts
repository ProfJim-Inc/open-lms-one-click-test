import { createHash, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { rowsOf } from '../courses/raw.js';
import { type Database } from '../sign-in.js';

/** Long enough to watch with pauses; each range request is checked anyway, so this only bounds a leaked address. */
const LIFETIME_SECONDS = sql`least(greatest(2 * v.duration_seconds, 1800), 14400)`;

export const tokenHashOf = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export interface PlaybackRequest {
  organisationId: string;
  userId: string;
  attemptId: string;
  launchId: string;
}

/** `no_file`: the course plays an address, not an uploaded file. */
export type PlaybackRefusal =
  'not_found' | 'not_enrolled' | 'not_published' | 'deactivated' | 'superseded' | 'no_file';

export type PlaybackResult =
  | ({ status: 'granted'; token: string; expiresAt: Date } & Omit<Granted, 'expiresAt'>)
  | { status: PlaybackRefusal };

// Who may watch, written once for granting and for every range request. A finished attempt may
// watch again: rewatching is allowed, only reports stop counting.
const MAY_WATCH = sql`e.id = a.enrolment_id and e.removed_at is null
  and c.id = e.course_id and c.published and c.kind = 'video'
  and u.id = e.user_id and u.organisation_id = a.organisation_id and u.status = 'active'
  and v.id = c.video_id and v.state = 'ready'`;

interface Granted {
  videoId: string;
  expiresAt: string;
  expiresInSeconds: number;
  contentType: string;
}

/** A new address for the attempt's file, for the player of the attempt's current launch. */
export async function grantPlayback(db: Database, request: PlaybackRequest) {
  const token = randomBytes(32).toString('base64url');
  const [granted] = await rowsOf<Granted>(
    db,
    sql`insert into video_playback_grants (token_hash, organisation_id, attempt_id, video_id, expires_at)
        select ${tokenHashOf(token)}, a.organisation_id, a.id, v.id,
               now() + make_interval(secs => ${LIFETIME_SECONDS})
        from attempts a, enrolments e, courses c, users u, videos v
        where a.id = ${request.attemptId} and a.organisation_id = ${request.organisationId}
          and a.state->>'launchId' = ${request.launchId}::text
          and e.user_id = ${request.userId} and ${MAY_WATCH}
        returning video_id::text as "videoId",
          to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "expiresAt",
          floor(extract(epoch from expires_at - now()))::int as "expiresInSeconds",
          (select content_type from videos where id = video_id) as "contentType"`,
  );
  if (granted) {
    await startOverInAnotherFile(db, request, granted.videoId);
    const expiresAt = new Date(granted.expiresAt);
    return { ...granted, status: 'granted', token, expiresAt } as const;
  }
  return { status: await whyNoPlayback(db, request) };
}

/** The file was replaced while the player was open: the place in the old one means nothing now. */
async function startOverInAnotherFile(db: Database, request: PlaybackRequest, videoId: string) {
  await db.execute(
    sql`update attempts
        set state = (state - 'positionSeconds') || jsonb_build_object('videoId', ${videoId}::text)
        where id = ${request.attemptId} and state->>'launchId' = ${request.launchId}::text
          and state->>'videoId' is distinct from ${videoId}::text`,
  );
}

interface Standing {
  removed: boolean;
  published: boolean;
  active: boolean;
  current: boolean;
  file: boolean;
}

async function whyNoPlayback(db: Database, request: PlaybackRequest): Promise<PlaybackRefusal> {
  const [found] = await rowsOf<Standing>(
    db,
    sql`select e.removed_at is not null as "removed", c.published as "published",
               u.status = 'active' as "active",
               coalesce(a.state->>'launchId' = ${request.launchId}::text, false) as "current",
               c.video_id is not null as "file"
        from attempts a
        join enrolments e on e.id = a.enrolment_id
        join courses c on c.id = e.course_id
        join users u on u.id = e.user_id
        where a.id = ${request.attemptId} and a.organisation_id = ${request.organisationId}
          and e.user_id = ${request.userId}`,
  );
  if (!found) {
    return 'not_found';
  }
  const order: [boolean, PlaybackRefusal][] = [
    [found.removed, 'not_enrolled'],
    [!found.active, 'deactivated'],
    [!found.published, 'not_published'],
    [!found.file, 'no_file'],
    [!found.current, 'superseded'],
  ];
  return order.find(([refused]) => refused)?.[1] ?? 'not_found';
}

export interface MediaFile {
  storageKey: string;
  byteSize: number;
  contentType: string;
}

/** The file a token may load right now, or nothing: one statement for each range request. */
export async function mediaFor(db: Database, token: string): Promise<MediaFile | undefined> {
  const [file] = await rowsOf<MediaFile>(
    db,
    sql`select v.storage_key as "storageKey", v.byte_size::float8 as "byteSize",
               v.content_type as "contentType"
        from video_playback_grants g, attempts a, enrolments e, courses c, users u, videos v
        where g.token_hash = ${tokenHashOf(token)} and g.expires_at > now()
          and a.id = g.attempt_id and a.organisation_id = g.organisation_id
          and v.id = g.video_id and ${MAY_WATCH}`,
  );
  return file ? { ...file, byteSize: Number(file.byteSize) } : undefined;
}
