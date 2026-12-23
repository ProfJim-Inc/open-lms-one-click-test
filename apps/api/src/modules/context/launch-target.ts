import { type CourseKindName, type CourseRow } from '@open-lms/db';

/** The course kinds that run on their own server and are handed the learner's context. */
export const CONTEXT_KINDS = ['coach', 'roleplay'] as const satisfies readonly CourseKindName[];
export type ContextKind = (typeof CONTEXT_KINDS)[number];

/** Where one coach or roleplay course opens, and what its signed packet is addressed to. */
export interface LaunchTarget {
  kind: ContextKind;
  /** What the course page opens in its iframe. The packet never goes in it. */
  launchUrl: string;
  /** The origin of `launchUrl`: the packet's `aud`. */
  audience: string;
  /** The id the far end knows the item by: the packet's `tgt`. */
  targetId: string;
}

// The page of one item under its server's address, as the coach and roleplay apps name it.
const PAGE: Record<ContextKind, string> = { coach: 'session', roleplay: 'i' };

const isContextKind = (kind: CourseRow['kind']): kind is ContextKind =>
  CONTEXT_KINDS.some((known) => known === kind);

type Launchable = Pick<CourseRow, 'kind' | 'contentUrl' | 'launchTargetId'>;

/** The launch target of a coach or roleplay course; undefined for any other course. */
export function launchTargetOf(course: Launchable): LaunchTarget | undefined {
  const { kind, contentUrl, launchTargetId: targetId } = course;
  if (!isContextKind(kind) || !contentUrl || !targetId || !URL.canParse(contentUrl)) {
    return undefined;
  }
  const server = new URL(contentUrl);
  const base = server.origin + server.pathname.replace(/\/+$/, '');
  return {
    kind,
    launchUrl: `${base}/${PAGE[kind]}/${encodeURIComponent(targetId)}?embed=true`,
    audience: server.origin,
    targetId,
  };
}
