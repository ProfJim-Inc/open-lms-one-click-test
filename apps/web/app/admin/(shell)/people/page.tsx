import { adminPage, adminTitle } from '../../_guard/admin-page';
import { PEOPLE_HEADING } from './_copy/people';
import { loadInviteSetup } from './_invite/setup';
import { parseListState, searchRefused, type AddressParams } from './_list/list-state';
import { loadList } from './_list/load';
import { PeopleScreen } from './_list/PeopleScreen';
import { seesEveryone } from './_sections/scope';

interface PageProps {
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('people');

export default adminPage('people', async ({ me }, props: PageProps | undefined) => {
  const params = (await props?.searchParams) ?? {};
  const canInvite = me.permissions.includes('people.manage');
  const viewer = { id: me.id, permissions: me.permissions };
  const [view, invite] = await Promise.all([
    loadList(parseListState(params), viewer),
    canInvite ? loadInviteSetup(viewer) : null,
  ]);
  return (
    <PeopleScreen
      title={PEOPLE_HEADING}
      view={view}
      invite={invite}
      teamsOnly={!seesEveryone(me)}
      refusedSearch={searchRefused(params)}
    />
  );
});
