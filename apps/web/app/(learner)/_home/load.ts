import 'server-only';
import type { ApiResult } from '../../_api/call';
import { listMyCourses } from '../../_api/learning';
import type { MyCourse } from '../../_api/my-course';
import { loadCourses, loadProfile } from '../_learning/load';
import { skillsOf } from '../_learning/totals';
import { coachFromSettings, loadCoach } from './coach';
import { courseCards, isAllFinished } from './course-cards';
import type { LearnerHome, Skill } from './model';
import { SAMPLE_HOME } from './sample';
import { usesSample } from './uses-sample';

// Far more than anyone has. It only stops a cursor that never ends.
const MOST_PAGES = 50;

/**
 * The first page that has a course to show: a whole page can be finished courses that were taken
 * offline. Without its courses the home still opens, and says that they could not load.
 */
async function homeCourses(): Promise<Pick<LearnerHome, 'courses' | 'hasFinishedAll'>> {
  const read: MyCourse[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const result = cursor === undefined ? await loadCourses() : await listMyCourses(cursor);
    if (!result.ok) {
      break;
    }
    const { items, nextCursor } = result.data;
    read.push(...items);
    const courses = courseCards(items);
    if (courses.length > 0 || nextCursor === null) {
      return { courses, hasFinishedAll: isAllFinished(read) };
    }
    cursor = nextCursor;
  }
  return { courses: null };
}

/** Everything the home needs. The courses are read only while the person has no skills. */
export async function loadLearnerHome(): Promise<ApiResult<LearnerHome>> {
  if (usesSample()) {
    const coach = coachFromSettings();
    const shown = coach.href === null ? SAMPLE_HOME.coach : coach;
    return { ok: true, data: { ...SAMPLE_HOME, coach: shown } };
  }
  const [coach, profile] = await Promise.all([loadCoach(), loadProfile()]);
  if (!profile.ok) {
    return profile;
  }
  const skills = skillsOf(profile.data).map(({ id, title, level, target }): Skill => ({
    id,
    title,
    score: null,
    standing: { level, target },
    href: `/skills/${id}`,
  }));
  return skills.length > 0
    ? { ok: true, data: { coach, skills } }
    : { ok: true, data: { coach, skills, ...(await homeCourses()) } };
}
