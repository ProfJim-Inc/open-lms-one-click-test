import { type Transaction } from '../audit.js';
import { holdLiveLtiTool } from '../lti/tools.js';
import { type courses } from '../schema.js';

export type CourseRow = typeof courses.$inferSelect;
export type CourseKindName = NonNullable<CourseRow['kind']>;

export interface CourseContentValues {
  kind: CourseKindName;
  /**
   * Null for content that is not at an address, such as an uploaded package. Left out, the
   * course's uploaded video stays and only the share to watch changes.
   */
  contentUrl?: string | null;
  completionRule: NonNullable<CourseRow['completionRule']>;
  completionPercent?: number | null;
  durationSeconds?: number | null;
  /** For an LTI course; `contentUrl` empty means the tool's own target link. */
  ltiToolId?: string | null;
  /** Only a coach or roleplay has one: the id its own server knows it by. */
  launchTargetId?: string | null;
}

const ruleColumns = (content: CourseContentValues) => ({
  kind: content.kind,
  completionRule: content.completionRule,
  completionPercent: content.completionPercent ?? null,
});

/** Content that says where it is, or that it is nowhere, with everything it writes. */
export type PlacedContent = CourseContentValues & { contentUrl: string | null };

export const placedColumns = (content: PlacedContent) => ({
  ...ruleColumns(content),
  contentUrl: content.contentUrl,
  videoId: null,
  durationSeconds: content.durationSeconds ?? null,
  ltiToolId: content.ltiToolId ?? null,
  launchTargetId: content.launchTargetId ?? null,
});

export const CONTENT_COLUMNS = [
  'kind',
  'contentUrl',
  'completionRule',
  'completionPercent',
  'durationSeconds',
  'ltiToolId',
  'launchTargetId',
  'videoId',
] as const satisfies (keyof ReturnType<typeof placedColumns>)[];

/** The columns content writes. Anything in place of an uploaded video lets the video go. */
export const contentColumns = (content: CourseContentValues) =>
  content.contentUrl === undefined
    ? ruleColumns(content)
    : placedColumns({ ...content, contentUrl: content.contentUrl });

/**
 * An LTI course names a tool that is registered and not removed, held so that a removal waits;
 * an empty `contentUrl` takes the tool's target link. Undefined when there is no such tool.
 */
export async function withLiveTool(
  tx: Transaction,
  organisationId: string,
  content: CourseContentValues,
): Promise<CourseContentValues | undefined> {
  if (content.kind !== 'lti') {
    return { ...content, ltiToolId: null };
  }
  const tool = content.ltiToolId
    ? await holdLiveLtiTool(tx, organisationId, content.ltiToolId)
    : undefined;
  return tool && { ...content, contentUrl: content.contentUrl || tool.targetLinkUri };
}
