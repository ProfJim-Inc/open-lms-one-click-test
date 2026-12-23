import { type ItemLaunchResponse } from '@open-lms/contracts';
import { REPORT_EVERY_SECONDS, videoFiles, type Database, type LaunchResult } from '@open-lms/db';
import { playbackFor } from '../videos/playback.js';
import { toAttemptProgress, toContent } from './course-shapes.js';

type Launched = Extract<LaunchResult, { status: 'launched' }>;
type Owner = { organisationId: string; userId: string };

/** What a player needs, less what only a package has. Undefined when the course changed since the launch. */
export async function launchAnswer(
  db: Database,
  owner: Owner,
  { attempt, course, item, launchId }: Launched,
): Promise<Omit<ItemLaunchResponse, 'scorm' | 'cmi5' | 'lti'> | undefined> {
  const { videoId } = course;
  const files = videoId ? await videoFiles(db, owner.organisationId, [videoId]) : undefined;
  const content = toContent({ ...course, ...item }, files?.get(videoId ?? ''));
  if (!content) {
    return undefined;
  }
  const opened = item ?? course;
  const request = { ...owner, attemptId: attempt.id, launchId };
  return {
    attempt: toAttemptProgress(attempt),
    course: { id: course.id, title: course.title },
    item: { id: opened.id, title: opened.title },
    content,
    resumePositionSeconds: attempt.positionSeconds,
    reportEverySeconds: REPORT_EVERY_SECONDS,
    launchId,
    playback: videoId ? await playbackFor(db, request) : null,
  };
}
