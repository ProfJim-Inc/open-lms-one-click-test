import { sql } from 'drizzle-orm';
import { check, type AnyPgColumn } from 'drizzle-orm/pg-core';

type ContentColumns = Record<
  | 'kind'
  | 'completionRule'
  | 'contentUrl'
  | 'durationSeconds'
  | 'completionPercent'
  | 'launchTargetId',
  AnyPgColumn
>;

/** As for a course's own content, which `courses_rule_fits_kind` holds to the same. */
export const contentChecks = (table: string, t: ContentColumns) => [
  check(
    `${table}_rule_fits_kind`,
    sql`(${t.kind} = 'link' and ${t.completionRule} in ('on_open', 'on_confirm')
      and ${t.contentUrl} is not null and ${t.durationSeconds} is null and ${t.completionPercent} is null)
    or (${t.kind} = 'video' and ${t.completionRule} = 'watched_share'
      and ${t.contentUrl} is not null and ${t.completionPercent} is not null and ${t.completionPercent} between 1 and 100)
    or (${t.kind} in ('coach', 'roleplay') and ${t.completionRule} = 'on_result'
      and ${t.contentUrl} is not null and ${t.contentUrl} !~ '[?#]'
      and ${t.durationSeconds} is null and ${t.completionPercent} is null)
    or (${t.kind} in ('scorm', 'cmi5') and ${t.completionRule} = 'content_reports'
      and ${t.contentUrl} is null and ${t.durationSeconds} is null and ${t.completionPercent} is null)`,
  ),
  check(
    `${table}_launch_target_fits_kind`,
    sql`(${t.launchTargetId} is not null) = (${t.kind} in ('coach', 'roleplay'))`,
  ),
  check(`${table}_launch_target_plain`, sql`${t.launchTargetId} ~ '^[A-Za-z0-9_-]{1,128}$'`),
];
