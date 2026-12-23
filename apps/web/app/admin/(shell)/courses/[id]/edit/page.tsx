import { loadCategoryNames } from '../../../../../_api/courses';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import { CourseScreen } from '../../_course/CourseScreen';
import { loadCourseView } from '../../_course/load';
import { rulesOf, valuesOf } from '../../_form/course-form';
import { CourseForm } from '../../_form/CourseForm';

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
  const { course } = view;
  return (
    <CourseForm
      course={{ id: course.id, title: course.title }}
      rules={rulesOf(course)}
      initial={valuesOf(course)}
      categories={await loadCategoryNames()}
    />
  );
});
