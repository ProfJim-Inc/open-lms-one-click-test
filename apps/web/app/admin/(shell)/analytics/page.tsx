import { adminPage, adminTitle } from '../../_guard/admin-page';
import type { AddressParams } from '../../_list/search-state';
import { analyticsSearchRefused, parseAnalyticsState } from './_screen/address';
import { AnalyticsScreen } from './_screen/AnalyticsScreen';
import { loadAnalytics } from './_screen/load';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('analytics');

export default adminPage('analytics', async ({ me }, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const view = await loadAnalytics(
    parseAnalyticsState(params),
    me.permissions.includes('progress.read'),
  );
  return (
    <AnalyticsScreen
      view={view}
      refusedSearch={analyticsSearchRefused(params)}
      exportFailed={params.export === 'failed'}
    />
  );
});
