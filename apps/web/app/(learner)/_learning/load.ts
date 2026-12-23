import 'server-only';
import { cache } from 'react';
import type { MyCourseList } from '../../_api/my-course';
import type { ApiResult } from '../../_api/call';
import { listMyConnections } from '../../_api/connections';
import { listMyCourses, readMyProfile, readMySummary } from '../../_api/learning';
import { connectorOf } from '../_connections/connection-copy';
import { usesSample } from '../_home/uses-sample';
import type { Connector, Course, Learning, Upskill } from './model';
import { SAMPLE_CONNECTORS, SAMPLE_SKILLS, SAMPLE_UPSKILL } from './sample';
import { SAMPLE_COURSES } from './sample-courses';
import { SAMPLE_COURSE_LIST, SAMPLE_DUE } from './sample-list';
import { sampleSummary } from './sample-summary';
import { skillsOf, totalsOf, upskillOf } from './totals';

/** The first page of the person's courses. */
export const loadCourses = async (): Promise<ApiResult<MyCourseList>> =>
  usesSample() ? { ok: true, data: SAMPLE_COURSE_LIST } : listMyCourses(undefined);

/** The API gives due dates to learning paths only (see paths.ts), so these are samples. */
export const loadDueDates = (): Readonly<Record<string, string>> | undefined =>
  usesSample() ? SAMPLE_DUE : undefined;

/** A sample course with its modules. The API's courses have none yet, and play on their own page. */
export const sampleCourse = (id: string): Course | undefined =>
  SAMPLE_COURSES.find((course) => course.id === id);

// The page and its browser-tab title both need the profile; one request asks the API once.
export const loadProfile = cache(() => readMyProfile());

/** One skill of the person's profile. `undefined` says there is no such skill in it. */
export async function loadUpskill(skillId: string): Promise<ApiResult<Upskill | undefined>> {
  if (usesSample()) {
    return { ok: true, data: SAMPLE_UPSKILL.find(({ id }) => id === skillId) };
  }
  const profile = await loadProfile();
  return profile.ok ? { ok: true, data: upskillOf(profile.data, skillId) } : profile;
}

/** What the person's courses add up to, and where they stand on each skill. */
export async function loadLearning(): Promise<ApiResult<Learning>> {
  if (usesSample()) {
    const courses = totalsOf(sampleSummary(new Date()));
    return { ok: true, data: { courses, skills: SAMPLE_SKILLS } };
  }
  const [summary, profile] = await Promise.all([readMySummary(), loadProfile()]);
  if (!summary.ok) {
    return summary;
  }
  if (!profile.ok) {
    return profile;
  }
  return {
    ok: true,
    data: { courses: totalsOf(summary.data), skills: skillsOf(profile.data) },
  };
}

/** The accounts the person can connect. None while an admin has not set any up. */
export async function loadConnectors(): Promise<ApiResult<readonly Connector[]>> {
  if (usesSample()) {
    return { ok: true, data: SAMPLE_CONNECTORS };
  }
  const result = await listMyConnections();
  return result.ok ? { ok: true, data: result.data.items.map(connectorOf) } : result;
}
