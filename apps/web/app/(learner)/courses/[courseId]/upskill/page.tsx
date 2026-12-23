import { redirect } from 'next/navigation';
import { readCourseOnce, readOutlineOnce } from '../../../_course/read';
import { courseRefused } from '../../../_course/refused';
import { learnerPage, learnerTitle } from '../../../_guard/learner-page';
import { usesSample } from '../../../_home/uses-sample';
import { upskillOf } from '../../../_learning/course-upskill';
import { currentTheme } from '../../../_themes';
import { coursePath } from '../../../_ui/routes';

interface Props {
  params: Promise<{ courseId: string }>;
}

export const generateMetadata = learnerTitle<Props>(async ({ params }) => {
  const { courseId } = await params;
  const result = usesSample() ? null : await readCourseOnce(courseId);
  return result?.ok ? result.data.course.title : 'Course';
});

/** What a course holds, by type. It only reads: each item starts on its own page. */
export default learnerPage<Props>(async (_context, { params }) => {
  const { courseId } = await params;
  if (usesSample()) {
    redirect(coursePath(courseId));
  }
  const course = await readCourseOnce(courseId);
  if (!course.ok) {
    return courseRefused(course.failure);
  }
  const { Upskill } = currentTheme();
  if ((course.data.itemCounts?.total ?? 0) === 0) {
    return <Upskill upskill={upskillOf(course.data, null)} />;
  }
  const outline = await readOutlineOnce(courseId);
  return outline.ok ? (
    <Upskill upskill={upskillOf(course.data, outline.data)} />
  ) : (
    courseRefused(outline.failure)
  );
});
