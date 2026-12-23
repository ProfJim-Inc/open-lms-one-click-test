import type { Course, ShownContent } from '../../../../_api/course-shape';

type Replaceable = Extract<ShownContent, { kind: 'link' | 'video' }>;

/** Whether this page may put a video in the course: a package is only replaced by a package. */
export const takesVideo = (content: Course['content']): content is Replaceable | null =>
  content === null || content.kind === 'link' || content.kind === 'video';
