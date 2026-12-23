import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { rowsOf } from '../courses/raw.js';
import * as schema from '../schema.js';
import { type Database } from '../sign-in.js';

const { videoPlaybackGrants, videos } = schema;

export interface VideoGarbage {
  id: string;
  storageKey: string;
  storageUploadId: string | null;
}

/**
 * Marks up to `limit` rows whose files are not wanted and returns them: uploads past their
 * time, files no course plays, and rows an earlier sweep marked but could not finish. Nothing
 * is held open while storage is asked to delete. A file is left alone for its first minutes:
 * it may have become a course's while this statement was looking.
 */
export function claimVideoGarbage(db: Database, limit = 50): Promise<VideoGarbage[]> {
  return rowsOf<VideoGarbage>(
    db,
    sql`update videos set state = 'deleting'
        where id in (
          select id from videos
          where (state in ('uploading', 'completing') and expires_at < now())
             or (state = 'ready' and ready_at < now() - interval '5 minutes'
               and not exists (select 1 from courses where video_id = videos.id))
             or state = 'deleting'
          order by created_at
          limit ${limit}
          for update skip locked)
        returning id::text as "id", storage_key as "storageKey",
          storage_upload_id as "storageUploadId"`,
  );
}

/** After storage has let go of their files. A row no longer marked is left alone. */
export async function forgetVideos(db: Database, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  await db.delete(videos).where(and(inArray(videos.id, [...ids]), eq(videos.state, 'deleting')));
}

/** Which of these storage upload ids a row still knows. */
export async function knownStorageUploads(
  db: Database,
  storageUploadIds: readonly string[],
): Promise<Set<string>> {
  if (storageUploadIds.length === 0) {
    return new Set();
  }
  const rows = await db
    .select({ id: videos.storageUploadId })
    .from(videos)
    .where(inArray(videos.storageUploadId, [...storageUploadIds]));
  return new Set(rows.map((row) => row.id as string));
}

export async function forgetExpiredGrants(db: Database): Promise<number> {
  const gone = await db
    .delete(videoPlaybackGrants)
    .where(lt(videoPlaybackGrants.expiresAt, sql`now()`))
    .returning({ hash: videoPlaybackGrants.tokenHash });
  return gone.length;
}
