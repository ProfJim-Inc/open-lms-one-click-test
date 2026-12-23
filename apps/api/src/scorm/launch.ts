import { type ScormLaunch } from '@open-lms/contracts';
import { type Alongside, openScormLaunch } from '@open-lms/db';
import { type ObjectStore } from '../storage/object-store.js';
import { contentOff } from './off.js';
import { type ContentSettings, originFor } from './content/settings.js';
import { newToken, TOKEN_SECONDS } from './content/token.js';
import { carriesOn } from './runtime/replay.js';

/** What SCORM courses need: somewhere to keep packages, and an origin to play them from. */
export interface ScormContent {
  store: ObjectStore;
  settings: ContentSettings;
}

interface ScormOpening {
  /** Opens a session for a launch of SCORM content. Any other kind is left alone. */
  open: Alongside;
  /** What was opened: null for another kind of content. */
  opened: () => ScormLaunch | null;
}

/** The SCORM side of one launch. The token is made here and leaves only in the answer. */
export function scormLaunch(scorm: ScormContent | undefined): ScormOpening {
  let answer: ScormLaunch | null = null;
  const open: Alongside = async (tx, { attempt, course, item, launchId }) => {
    if ((item ?? course).kind !== 'scorm') {
      return;
    }
    if (!scorm) {
      throw contentOff('SCORM');
    }
    const { token, tokenHash } = newToken();
    const opened = await openScormLaunch(tx, {
      organisationId: course.organisationId,
      courseId: course.id,
      itemId: item?.id ?? null,
      attemptId: attempt.id,
      launchId,
      tokenHash,
      validForSeconds: TOKEN_SECONDS,
      timeSpentSeconds: attempt.timeSpentSeconds,
      carriesOn,
    });
    answer = {
      scormVersion: opened.package.scormVersion,
      playerUrl: `${originFor(scorm.settings, opened.package.id)}/s/${token}/`,
      expiresAt: opened.expiresAt.toISOString(),
    };
  };
  return { open, opened: () => answer };
}
