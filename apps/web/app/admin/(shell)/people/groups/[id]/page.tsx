import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { PageRefused } from '../../../../_ui/pages';
import type { AddressParams } from '../../../../_list/search-state';
import { GroupScreen } from '../_group/GroupScreen';
import { loadGroupView } from '../_group/load';
import { membersSearchRefused, parseMembersState } from '../_list/list-state';
import { seesEveryone } from '../../_sections/scope';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('people', { name: 'Group', mayOpen: seesEveryone });

export default adminPage('people', async ({ me }, props: PageProps | undefined) => {
  // The API reads groups across the organisation only.
  if (!seesEveryone(me)) {
    return <PageRefused label="Groups" />;
  }
  const [params, query = {}] = await Promise.all([props?.params, props?.searchParams]);
  const view = await loadGroupView(params?.id, parseMembersState(query));
  return (
    <GroupScreen
      view={view}
      canManage={me.permissions.includes('people.manage')}
      refusedSearch={membersSearchRefused(query)}
      created={query.created === '1'}
    />
  );
});
