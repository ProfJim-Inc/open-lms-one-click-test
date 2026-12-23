import type { AddressParams } from '../../../_list/search-state';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { LibraryScreen } from '../_library/LibraryScreen';
import { librarySearchRefused, parseLibraryState } from '../_library/library-state';
import { loadLibrary } from '../_library/load';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async (_, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const view = await loadLibrary(parseLibraryState(params));
  return <LibraryScreen view={view} refusedSearch={librarySearchRefused(params)} />;
});
