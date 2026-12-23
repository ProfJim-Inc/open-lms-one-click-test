import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { abilitiesOf } from '../../_course/abilities';
import type { AddressParams } from '../../_list/list-state';
import { loadAssignments } from '../_assigned/load';
import { loadPathLearners } from '../_learners/load';
import { loadPath } from '../_path/load';
import { PathScreen } from '../_path/PathScreen';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const view = await loadPath(params?.id);
  const abilities = abilitiesOf(me.permissions);
  // Who has the path and how far they are, each only for someone who may see it.
  const [assigned, learners] =
    view.kind === 'path'
      ? await Promise.all([
          abilities.remove ? loadAssignments(view.path.id) : null,
          abilities.readProgress ? loadPathLearners(view.path.id, query ?? {}) : null,
        ])
      : [null, null];
  return <PathScreen view={view} assigned={assigned} learners={learners} abilities={abilities} />;
});
