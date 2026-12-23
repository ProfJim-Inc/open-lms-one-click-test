import type { MyCourse } from '../../../../_api/my-course';
import { CourseView } from '../../../_course/CourseView';
import { ItemView } from '../../../_course/ItemView';
import { isSingle, itemsOf } from '../../../_course/outline-model';
import { readCourseOnce, readOutlineOnce } from '../../../_course/read';
import { courseRefused, PATHS } from '../../../_course/refused';
import { learnerPage, learnerTitle } from '../../../_guard/learner-page';
import { usesSample } from '../../../_home/uses-sample';
import { toCourse } from '../../../_learning/from-outline';
import { sampleCourse } from '../../../_learning/load';
import { currentTheme } from '../../../_themes';
import { LearnerMessage } from '../../../_ui/LearnerMessage';

interface Props {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const UNNAMED = 'Course';

export const generateMetadata = learnerTitle<Props>(async ({ params }) => {
  const { courseId } = await params;
  if (usesSample()) {
    return sampleCourse(courseId)?.title ?? UNNAMED;
  }
  const result = await readCourseOnce(courseId);
  return result.ok ? result.data.course.title : UNNAMED;
});

function SampleCourse({ courseId }: { courseId: string }) {
  const { Course } = currentTheme();
  const course = sampleCourse(courseId);
  return course ? (
    <Course course={course} />
  ) : (
    <LearnerMessage kind="course_not_found" {...PATHS} />
  );
}

/** A course of several items is a list to choose from; one of a single item opens as that item. */
async function modulesOf({ course }: MyCourse, openFailed: boolean) {
  const result = await readOutlineOnce(course.id);
  if (!result.ok) {
    return courseRefused(result.failure);
  }
  const outline = result.data;
  const { Course, Panel } = currentTheme();
  const only = isSingle(outline) ? itemsOf(outline)[0] : undefined;
  if (only === undefined) {
    return <Course course={toCourse(outline, course.description)} />;
  }
  const about = course.description;
  return (
    <Panel>
      <ItemView outline={outline} itemId={only.id} {...{ about, openFailed }} paths={PATHS} />
    </Panel>
  );
}

// The page only reads. A course starts, and completes, on what the learner does on it.
export default learnerPage<Props>(async (_context, { params, searchParams }) => {
  const { courseId } = await params;
  if (usesSample()) {
    return <SampleCourse courseId={courseId} />;
  }
  const result = await readCourseOnce(courseId);
  if (!result.ok) {
    return courseRefused(result.failure);
  }
  const course = result.data;
  const openFailed = (await searchParams).open === 'failed';
  if (course.available && (course.itemCounts?.total ?? 0) > 0) {
    return modulesOf(course, openFailed);
  }
  const { Panel } = currentTheme();
  return (
    <Panel>
      <CourseView course={course} paths={PATHS} openFailed={openFailed} />
    </Panel>
  );
});
