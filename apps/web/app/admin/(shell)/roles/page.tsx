import { adminPage, adminTitle } from '../../_guard/admin-page';
import type { AddressParams } from '../../_list/search-state';
import { parseRolesState } from './_state/address';
import { loadRoles } from './_state/load';
import { RolesScreen } from './_screen/RolesScreen';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('roles');

export default adminPage('roles', async ({ me }, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const view = await loadRoles(parseRolesState(params));
  return <RolesScreen view={view} viewer={{ id: me.id, permissions: me.permissions }} />;
});
