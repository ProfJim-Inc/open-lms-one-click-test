import { redirect } from 'next/navigation';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { loadCourseView } from '../../_course/load';
import { contentPath } from '../../_course/model';
import { PackageScreen } from '../../_package/PackageScreen';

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
  const { id, title, published, content, moduleCounts } = view.course;
  if (moduleCounts) {
    // A package goes into one of its modules, chosen there.
    redirect(contentPath(id));
  }
  return <PackageScreen course={{ id, title, published, has: content?.kind ?? 'nothing' }} />;
});
