import { z } from 'zod';

export const COURSE_KINDS = ['link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5', 'lti'] as const;
export const CourseKind = z.enum(COURSE_KINDS);
export type CourseKind = z.infer<typeof CourseKind>;

export const MAX_URL_LENGTH = 2048;
export const MAX_VIDEO_SECONDS = 86_400;
export const DEFAULT_WATCHED_PERCENT = 90;

function parsed(value: string): URL | undefined {
  return URL.canParse(value) ? new URL(value) : undefined;
}

function isOpenableByABrowser(value: string): boolean {
  const url = parsed(value);
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    return false;
  }
  return url.hostname !== '' && url.username === '' && url.password === '';
}

/** An http or https address with no name or password, stored as the URL parser writes it out. */
export const ContentUrl = z
  .string({ error: ({ input }) => (input === undefined ? 'Give an address' : undefined) })
  .max(MAX_URL_LENGTH)
  .refine(isOpenableByABrowser, 'Give a full http or https address, without a name or password')
  .transform((value) => new URL(value).href)
  .pipe(z.string().max(MAX_URL_LENGTH));

/** A link opens somewhere the LMS cannot see into, so it is done when opened or when confirmed. */
export const LinkCompletionRule = z.enum(['on_confirm', 'on_open']);
export type LinkCompletionRule = z.infer<typeof LinkCompletionRule>;

const Seconds = z.int().min(1).max(MAX_VIDEO_SECONDS);
const Percent = z.int().min(1).max(100);

export const VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;
export const VideoType = z.enum(VIDEO_TYPES);
export type VideoType = z.infer<typeof VideoType>;

/** A course's uploaded file. The length was read from the file, not typed by anyone. */
export const VideoFile = z.object({
  videoId: z.guid(),
  fileName: z.string(),
  byteSize: z.int(),
  contentType: VideoType,
  durationSeconds: Seconds,
  uploadedAt: z.iso.datetime(),
});
export type VideoFile = z.infer<typeof VideoFile>;

const LinkInput = z.strictObject({
  kind: z.literal('link'),
  url: ContentUrl,
  completionRule: LinkCompletionRule.default('on_confirm'),
});

const VideoInput = z.strictObject({
  kind: z.literal('video'),
  url: ContentUrl,
  /** Needed before the course can be published: completion is measured against it. */
  durationSeconds: Seconds.nullable().default(null),
  completionPercent: Percent.default(DEFAULT_WATCHED_PERCENT),
});

const LtiInput = z.strictObject({
  kind: z.literal('lti'),
  /** A registered LTI tool; the tool reports completion. */
  toolId: z.guid(),
  /** Where in the tool this course starts. Unset: the tool's own target link. */
  url: ContentUrl.optional(),
});

const CourseVideoInput = VideoInput.extend({
  /** Left out to keep the course's uploaded file, and change only the share to watch. */
  url: ContentUrl.optional(),
}).refine((video) => video.url !== undefined || video.durationSeconds === null, {
  message: 'The length of an uploaded file is read from the file',
  path: ['durationSeconds'],
});

/** A SCORM or cmi5 package is not here: it is uploaded, never set by a field. */
export const CourseContentInput = z.discriminatedUnion('kind', [
  LinkInput,
  CourseVideoInput,
  LtiInput,
]);
export type CourseContentInput = z.infer<typeof CourseContentInput>;

/** For one item of a course made of modules. An LTI tool is still a whole course only. */
export const ItemContentInput = z.discriminatedUnion('kind', [LinkInput, VideoInput]);
export type ItemContentInput = z.infer<typeof ItemContentInput>;

/** A coach or roleplay runs on its own server: `url` is that server, `targetId` its id there. */
const launchedContent = <Kind extends 'coach' | 'roleplay'>(kind: Kind) =>
  z.object({ kind: z.literal(kind), url: z.string(), targetId: z.string().min(1) });

export const CourseContent = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('link'), url: z.string(), completionRule: LinkCompletionRule }),
  z.object({
    kind: z.literal('video'),
    /** Exactly one of `url` and `file` is set: a video by address, or an uploaded file. */
    url: z.string().nullable(),
    file: VideoFile.nullable(),
    durationSeconds: Seconds.nullable(),
    completionPercent: Percent,
  }),
  launchedContent('coach'),
  launchedContent('roleplay'),
  z.object({ kind: z.literal('lti'), toolId: z.guid(), url: z.string() }),
  z.object({ kind: z.literal('scorm') }),
  z.object({ kind: z.literal('cmi5') }),
]);
export type CourseContent = z.infer<typeof CourseContent>;
