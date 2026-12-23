import { z } from 'zod';
import { AttemptParams, Playback, PlaybackBody, VideoType } from '@open-lms/contracts';
import { mediaFor, type Database } from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { MEDIA_PATH, playbackFor } from '../videos/playback.js';
import { sendMedia } from '../videos/send-media.js';
import { type VideoOptions } from './video-uploads.js';

const MediaParams = z.object({ token: z.string().max(200) });
const MediaAnswer = z.object({
  storageKey: z.string(),
  byteSize: z.number(),
  contentType: VideoType,
});

function registerRenewal(api: Api, { db, store }: VideoOptions): void {
  /** A new address for my open player, before or after the last one ran out. */
  api.route({
    method: 'post',
    path: '/me/attempts/:attemptId/playback',
    access: 'signed-in',
    params: AttemptParams,
    body: PlaybackBody,
    response: Playback,
    errors: [
      'not_found',
      'not_enrolled',
      'course_not_published',
      'launch_superseded',
      'conflict',
      'storage_unavailable',
    ],
    handler: ({ principal, params, body }) => {
      store();
      return playbackFor(db(), {
        organisationId: principal.organisationId,
        userId: principal.id,
        attemptId: params.attemptId,
        launchId: body.launchId,
      });
    },
  });
}

async function playable(db: Database, token: string): Promise<z.infer<typeof MediaAnswer>> {
  const file = await mediaFor(db, token);
  if (!file) {
    throw new ApiError('playback_expired', 'This address no longer plays. Ask for a new one.');
  }
  return file as z.infer<typeof MediaAnswer>;
}

function registerMedia(api: Api, { db, store }: VideoOptions): void {
  // Public because a browser's player sends no sign-in with it: the token in the address is
  // the credential, and who it was given to is checked again on every request
  // and while a long answer is sent.
  api.route({
    method: 'get',
    path: `${MEDIA_PATH}/:token`,
    access: 'public',
    params: MediaParams,
    response: MediaAnswer,
    statuses: [200, 206, 416],
    sends: VideoType.options,
    errors: ['playback_expired', 'storage_unavailable'],
    handler: ({ params }) => {
      store();
      return playable(db(), params.token);
    },
    send: (file, req, res) => {
      const check = () => playable(db(), String(req.params.token));
      return sendMedia({ store: store(), file, check }, req, res);
    },
  });
}

export function registerPlaybackRoutes(api: Api, options: VideoOptions): void {
  registerRenewal(api, options);
  registerMedia(api, options);
}
