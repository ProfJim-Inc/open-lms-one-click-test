import { PathParams } from '@open-lms/contracts';
import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import type { AddressParams } from '../../../courses/_list/list-state';
import { loadPathLearners } from '../../../courses/paths/_learners/load';
import { PathReport } from '../../../courses/paths/_report/PathReport';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('analytics');

export default adminPage('analytics', async (_, props: PageProps | undefined) => {
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const path = PathParams.safeParse({ pathId: params?.id });
  const view = path.success
    ? await loadPathLearners(path.data.pathId, query ?? {})
    : ({ kind: 'missing' } as const);
  return <PathReport view={view} />;
});
