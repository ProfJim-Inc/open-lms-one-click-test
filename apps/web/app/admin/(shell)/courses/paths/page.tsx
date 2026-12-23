import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { searchRefused, type AddressParams } from '../_list/list-state';
import { parsePathsState } from './_list/list-state';
import { loadPaths } from './_list/load';
import { PathsScreen } from './_list/PathsScreen';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async (_, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const view = await loadPaths(parsePathsState(params));
  return <PathsScreen view={view} refusedSearch={searchRefused(params)} />;
});
