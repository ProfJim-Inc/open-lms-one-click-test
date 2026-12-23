import { sql, type SQL } from 'drizzle-orm';
import { check, foreignKey, index, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { ltiTools } from './lti-tools.js';

type AddressColumns = Record<
  'kind' | 'contentUrl' | 'thumbnailUrl' | 'launchTargetId',
  AnyPgColumn
>;

export const addressChecks = (t: AddressColumns) => [
  check('courses_content_url_http', httpAddress(t.contentUrl)),
  check('courses_thumbnail_url_http', httpAddress(t.thumbnailUrl)),
  check(
    'courses_launch_target_fits_kind',
    sql`(${t.launchTargetId} is not null) = (${t.kind} is not null and ${t.kind} in ('coach', 'roleplay'))`,
  ),
  // It becomes one segment of the launch address, so it holds nothing that could change the path.
  check('courses_launch_target_plain', sql`${t.launchTargetId} ~ '^[A-Za-z0-9_-]{1,128}$'`),
];

/** An LTI course names a tool of its own organisation, and no other kind names one. */
export const ltiCourseRules = (t: Record<'kind' | 'ltiToolId' | 'organisationId', AnyPgColumn>) => [
  check(
    'courses_lti_tool_fits_kind',
    sql`coalesce(${t.kind} = 'lti', false) = (${t.ltiToolId} is not null)`,
  ),
  foreignKey({
    name: 'courses_lti_tool_fk',
    columns: [t.ltiToolId, t.organisationId],
    foreignColumns: [ltiTools.id, ltiTools.organisationId],
  }),
  index('courses_lti_tool').on(t.ltiToolId),
];

const isKnownKind = (kind: AnyPgColumn): SQL =>
  sql`${kind} in ('link', 'video', 'coach', 'roleplay', 'scorm', 'cmi5', 'lti')`;

export const httpAddress = (column: AnyPgColumn): SQL =>
  sql`${column} ~ '^https?://' and char_length(${column}) <= 2048`;

type ContentColumns = Record<
  'kind' | 'contentUrl' | 'videoId' | 'durationSeconds' | 'completionRule' | 'completionPercent',
  AnyPgColumn
>;

/** What each kind of course needs, and what it must not have. */
export const contentChecks = (t: ContentColumns) => [
  check('courses_kind_known', isKnownKind(t.kind)),
  // Which kinds need an address is said per kind below: an uploaded file or package has none.
  check(
    'courses_content_all_or_none',
    sql`(${t.kind} is null) = (${t.completionRule} is null)
        and (${t.kind} is not null or (${t.contentUrl} is null and ${t.videoId} is null))`,
  ),
  check(
    'courses_rule_fits_kind',
    sql`${t.kind} is null
        or (${t.kind} = 'link' and ${t.completionRule} in ('on_open', 'on_confirm')
          and ${t.contentUrl} is not null and ${t.videoId} is null
          and ${t.durationSeconds} is null and ${t.completionPercent} is null)
        or (${t.kind} = 'video' and ${t.completionRule} = 'watched_share'
          and (${t.contentUrl} is null) <> (${t.videoId} is null)
          and ${t.completionPercent} is not null and ${t.completionPercent} between 1 and 100)
        or (${t.kind} in ('coach', 'roleplay') and ${t.completionRule} = 'on_result'
          and ${t.contentUrl} is not null and ${t.contentUrl} !~ '[?#]' and ${t.videoId} is null
          and ${t.durationSeconds} is null and ${t.completionPercent} is null)
        or (${t.kind} in ('scorm', 'cmi5') and ${t.completionRule} = 'content_reports'
          and ${t.contentUrl} is null and ${t.videoId} is null
          and ${t.durationSeconds} is null and ${t.completionPercent} is null)
        or (${t.kind} = 'lti' and ${t.completionRule} = 'tool_reports'
          and ${t.contentUrl} is not null and ${t.videoId} is null
          and ${t.durationSeconds} is null and ${t.completionPercent} is null)`,
  ),
];
