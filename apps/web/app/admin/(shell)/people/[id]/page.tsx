import { adminPage, adminTitle } from '../../../_guard/admin-page';
import type { AddressParams } from '../_list/list-state';
import { loadPersonView } from '../_person/load';
import { loadPersonGroups } from '../_person/person-groups';
import { PersonScreen } from '../_person/PersonScreen';
import { loadTeamRoles } from '../_person/team-roles';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('people');

export default adminPage('people', async ({ me }, props: PageProps | undefined) => {
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const [view, teamRoles, groups] = await Promise.all([
    loadPersonView(params?.id),
    loadTeamRoles(me, params?.id),
    loadPersonGroups(me, params?.id),
  ]);
  const viewer = { id: me.id, permissions: me.permissions };
  return (
    <PersonScreen
      view={view}
      viewer={viewer}
      added={query?.added === '1'}
      teamRoles={teamRoles}
      groups={groups}
    />
  );
});
