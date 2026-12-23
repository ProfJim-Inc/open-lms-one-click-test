import { loadCategoryNames } from '../../../../../_api/courses';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import type { AddressParams } from '../../_list/list-state';
import { ownerOf } from '../../_new/kept-course';
import { loadToolChoices } from '../../_tool/load';
import { ToolCourseScreen } from '../../_tool/ToolCourseScreen';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const [query, view, categories] = await Promise.all([
    props?.searchParams,
    loadToolChoices(),
    loadCategoryNames(),
  ]);
  const asked = query?.tool;
  return (
    <ToolCourseScreen
      view={view}
      asked={typeof asked === 'string' ? asked : null}
      isFromNew={query?.from === 'new'}
      owner={ownerOf(me)}
      categories={categories}
    />
  );
});
