import { AiCoach, AiCoachBody, AiCoachPicture, PictureBody } from '@open-lms/contracts';
import {
  findAiCoach,
  findAiCoachPicture,
  saveAiCoach,
  saveAiCoachPicture,
  type Database,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { type Api } from '../http/route.js';
import { actorOf } from '../people/answer.js';
import { pictureOf } from './picture.js';

const MANAGE = 'org.manage';
const PATH = '/admin/ai-coach';
const PICTURE_PATH = '/admin/ai-coach/picture';

function registerReadRoutes(api: Api, db: () => Database): void {
  /** The coach of the caller's organisation. Null in it: what the install has. */
  api.route({
    method: 'get',
    path: '/me/ai-coach',
    access: 'signed-in',
    response: AiCoach,
    handler: ({ principal }) => findAiCoach(db(), principal.organisationId),
  });

  /** The picture itself. */
  api.route({
    method: 'get',
    path: '/me/ai-coach/picture',
    access: 'signed-in',
    response: AiCoachPicture,
    errors: ['not_found'],
    handler: async ({ principal }) => {
      const row = await findAiCoachPicture(db(), principal.organisationId);
      if (!row) {
        throw new ApiError('not_found', 'The coach of this organisation has no picture of its own');
      }
      const { version, contentType, bytes } = row;
      return { version, contentType, data: bytes.toString('base64') };
    },
  });
}

/** The coach that learners see on every screen, for the caller's organisation only. */
export function registerAiCoachRoutes(api: Api, db: () => Database): void {
  registerReadRoutes(api, db);

  /** Switches the coach on or off, and sets its name and address. */
  api.route({
    method: 'put',
    path: PATH,
    access: MANAGE,
    body: AiCoachBody,
    response: AiCoach,
    handler: async ({ principal, requestId, body, log }) => {
      await saveAiCoach(db(), actorOf(principal, requestId), body);
      log({ level: 'info', msg: 'ai coach saved', isOn: body.isOn });
      return findAiCoach(db(), principal.organisationId);
    },
  });

  api.route({
    method: 'put',
    path: PICTURE_PATH,
    access: MANAGE,
    body: PictureBody,
    response: AiCoach,
    handler: async ({ principal, requestId, body, log }) => {
      const picture = pictureOf(body);
      await saveAiCoachPicture(db(), actorOf(principal, requestId), picture);
      log({ level: 'info', msg: 'ai coach picture saved', byteSize: picture.bytes.length });
      return findAiCoach(db(), principal.organisationId);
    },
  });

  api.route({
    method: 'delete',
    path: PICTURE_PATH,
    access: MANAGE,
    response: AiCoach,
    handler: async ({ principal, requestId, log }) => {
      await saveAiCoachPicture(db(), actorOf(principal, requestId), null);
      log({ level: 'info', msg: 'ai coach picture removed' });
      return findAiCoach(db(), principal.organisationId);
    },
  });
}
