import { adminPage, adminTitle } from '../../../_guard/admin-page';
import type { AddressParams } from '../../courses/_list/list-state';
import { parseReportsState } from '../../courses/paths/_list/list-state';
import { loadReportedPaths } from '../../courses/paths/_list/load';
import { PathsScreen } from '../../courses/paths/_list/PathsScreen';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('analytics');

export default adminPage('analytics', async (_, props: PageProps | undefined) => {
  const view = await loadReportedPaths(parseReportsState((await props?.searchParams) ?? {}));
  return <PathsScreen area="progress" view={view} />;
});
