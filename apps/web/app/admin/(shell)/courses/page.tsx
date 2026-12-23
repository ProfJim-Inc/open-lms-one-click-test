import { adminPage, adminTitle } from '../../_guard/admin-page';
import { CoursesScreen } from './_list/CoursesScreen';
import { parseListState, searchRefused, type AddressParams } from './_list/list-state';
import { loadList } from './_list/load';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const view = await loadList(parseListState(params), me.permissions.includes('progress.read'));
  return <CoursesScreen view={view} refusedSearch={searchRefused(params)} />;
});
