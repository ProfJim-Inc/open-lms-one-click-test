import { redirect } from 'next/navigation';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { loadCourseView } from '../../_course/load';
import { coursePath } from '../../_course/model';
import { ContentScreen } from '../../_modules/ContentScreen';
import { loadModules } from '../../_modules/load';
import { ownerOf } from '../../_new/kept-course';

interface PageProps {
  params?: Promise<{ id?: string }>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const view = await loadCourseView((await props?.params)?.id);
  if (view.kind !== 'course') {
    const abilities = abilitiesOf(me.permissions);
    return <CourseScreen view={view} learners={null} abilities={abilities} mark={null} />;
  }
  const { id, title, published } = view.course;
  const content = await loadModules(view.course);
  if (content.kind === 'whole') {
    redirect(coursePath(id));
  }
  return <ContentScreen course={{ id, title, published }} owner={ownerOf(me)} view={content} />;
});
