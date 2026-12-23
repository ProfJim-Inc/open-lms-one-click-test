import { adminPage, adminTitle } from '../../_guard/admin-page';
import { seesPeopleOf } from '../people/_sections/scope';
import { loadUnitView } from './_unit/load';
import { UnitCard } from './_unit/UnitCard';

interface PageProps {
  searchParams?: Promise<{ unit?: string | string[] }>;
}

export const generateMetadata = adminTitle('organisation');

/** The card of the unit in the address. The tree beside it is the layout, which stays. */
export default adminPage('organisation', async ({ me }, props: PageProps | undefined) => {
  const { unit } = (await props?.searchParams) ?? {};
  const view = await loadUnitView(unit, me.permissions.includes('roles.manage'));
  // A manager over this unit opens its people too, as the people list lets them.
  const seesPeople = view.kind === 'unit' && seesPeopleOf(me, view.unit);
  const managesPeople = me.permissions.includes('people.manage');
  return <UnitCard view={view} seesPeople={seesPeople} managesPeople={managesPeople} />;
});
