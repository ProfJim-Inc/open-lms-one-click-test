import { redirect } from 'next/navigation';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { loadCourseView } from '../../_course/load';
import { publishedPath } from '../../_course/model';
import { PublishScreen } from '../../_course/PublishScreen';
import type { AddressParams } from '../../_list/list-state';
import { loadModules } from '../../_modules/load';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const view = await loadCourseView(params?.id);
  if (view.kind !== 'course') {
    const abilities = abilitiesOf(me.permissions);
    return <CourseScreen view={view} learners={null} abilities={abilities} mark={null} />;
  }
  // Publishing draws this page again while the screen moves on, so both must lead to one place.
  if (view.course.published) {
    redirect(publishedPath(view.course.id));
  }
  const content = await loadModules(view.course);
  return <PublishScreen course={view.course} content={content} failed={query?.kept === '1'} />;
});
