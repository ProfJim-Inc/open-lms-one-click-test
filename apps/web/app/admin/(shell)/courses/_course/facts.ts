import type { CourseContentInput } from '@open-lms/contracts';
import type { ShownContent } from '../../../../_api/course-shape';
import type { PackageKind } from '../../../../_api/package-kind';

type Addressed = Exclude<ShownContent, { kind: PackageKind | 'other' }>;

const MINUTE = 60;
const HOUR = 3600;

/** A length or a time spent, as people say it: "12 min 34 s", "1 h 5 min". */
export function readableTime(totalSeconds: number): string {
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / HOUR);
  const minutes = Math.floor((whole % HOUR) / MINUTE);
  const seconds = whole % MINUTE;
  if (hours > 0) {
    return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
  }
  return `${seconds} s`;
}

// These run on their own server, which tells the LMS when they are done.
const ON_RESULT = {
  coach: 'Done when the coach sends back a result',
  roleplay: 'Done when the roleplay sends back a result',
  lti: 'Done when the tool sends back a result',
} as const;

/** When a course with an address or a file is done, saved or still being made, as a full thought. */
export function completionOf(content: Addressed | CourseContentInput): string {
  if (content.kind === 'video') {
    return `Done when ${content.completionPercent}% of it has been watched`;
  }
  if (content.kind !== 'link') {
    return ON_RESULT[content.kind];
  }
  return content.completionRule === 'on_open'
    ? 'Done as soon as the learner opens it'
    : 'Done when the learner says they have finished';
}
