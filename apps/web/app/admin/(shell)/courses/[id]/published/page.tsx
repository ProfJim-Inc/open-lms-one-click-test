import { redirect } from 'next/navigation';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { LiveScreen } from '../../_course/LiveScreen';
import { loadCourseView } from '../../_course/load';
import { coursePath, toCard } from '../../_course/model';

interface PageProps {
  params?: Promise<{ id?: string }>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const view = await loadCourseView((await props?.params)?.id);
  const abilities = abilitiesOf(me.permissions);
  if (view.kind !== 'course') {
    return <CourseScreen view={view} learners={null} abilities={abilities} mark={null} />;
  }
  // An old link to this page must not say a course is live after it was unpublished.
  if (!view.course.published) {
    redirect(coursePath(view.course.id));
  }
  return (
    <LiveScreen
      course={toCard(view.course)}
      counts={view.course.moduleCounts}
      canEnrol={abilities.enrol}
    />
  );
});
