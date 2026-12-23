import { loadCategoryNames } from '../../../../_api/courses';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { ownerOf } from '../_new/kept-course';
import { NewCourse } from '../_new/NewCourse';
import { hasTools } from '../_tool/load';

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }) => {
  const [categories, isWithTools] = await Promise.all([loadCategoryNames(), hasTools()]);
  return <NewCourse owner={ownerOf(me)} categories={categories} hasTools={isWithTools} />;
});
