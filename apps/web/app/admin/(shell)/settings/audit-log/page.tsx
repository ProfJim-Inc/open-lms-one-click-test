import { adminPage, adminTitle } from '../../../_guard/admin-page';
import type { AddressParams } from '../../../_list/search-state';
import { AuditScreen } from './_screen/AuditScreen';
import { parseAuditState } from './_state/address';
import { loadAudit } from './_state/load';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('audit');

export default adminPage('audit', async (_viewer, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  return <AuditScreen view={await loadAudit(parseAuditState(params))} />;
});
