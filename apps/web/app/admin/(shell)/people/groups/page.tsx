import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { PageRefused } from '../../../_ui/pages';
import type { AddressParams } from '../../../_list/search-state';
import { GroupsScreen } from './_list/GroupsScreen';
import { groupsSearchRefused, parseGroupsState } from './_list/list-state';
import { loadGroups } from './_list/load';
import { seesEveryone } from '../_sections/scope';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('people', { name: 'Groups', mayOpen: seesEveryone });

export default adminPage('people', async ({ me }, props: PageProps | undefined) => {
  // The API reads groups across the organisation only.
  if (!seesEveryone(me)) {
    return <PageRefused label="Groups" />;
  }
  const params = (await props?.searchParams) ?? {};
  const view = await loadGroups(parseGroupsState(params));
  return (
    <GroupsScreen
      view={view}
      canManage={me.permissions.includes('people.manage')}
      refusedSearch={groupsSearchRefused(params)}
      deleted={params.deleted === '1'}
    />
  );
});
