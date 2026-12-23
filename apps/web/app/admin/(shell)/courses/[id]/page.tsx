import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { loadAssigned } from '../_assigned/load';
import { abilitiesOf, type Abilities } from '../_course/abilities';
import { CourseScreen, type Mark } from '../_course/CourseScreen';
import { loadCountsOf } from '../_course/draft-counts';
import { loadCourseView } from '../_course/load';
import { loadLearners } from '../_learners/load';
import type { AddressParams } from '../_list/list-state';
import { loadMayRead } from '../_mayread/load';
import { loadModules } from '../_modules/load';

interface PageProps {
  params?: Promise<{ id?: string }>;
  searchParams?: Promise<AddressParams>;
}

export const generateMetadata = adminTitle('courses');

const MARKS = ['added', 'changed', 'enrol'] as const;

function markOf(query: AddressParams | undefined): Mark {
  return MARKS.find((mark) => query?.[mark] === '1') ?? null;
}

/** Who gets the course and who is on it, each only for someone who may see it. */
function loadPeople(id: string, abilities: Abilities, after: AddressParams[string]) {
  return Promise.all([
    abilities.remove ? loadAssigned(id) : null,
    abilities.readProgress ? loadLearners(id, after) : null,
  ]);
}

export default adminPage('courses', async ({ me }, props: PageProps | undefined) => {
  const [params, query] = await Promise.all([props?.params, props?.searchParams]);
  const view = await loadCourseView(params?.id);
  const abilities = abilitiesOf(me.permissions);
  const shared = { view, abilities, mark: markOf(query) };
  if (view.kind !== 'course') {
    return <CourseScreen {...shared} assigned={null} learners={null} />;
  }
  const [[assigned, learners], content, counts, mayRead] = await Promise.all([
    loadPeople(view.course.id, abilities, query?.after),
    loadModules(view.course),
    abilities.readProgress ? loadCountsOf(view.course) : null,
    loadMayRead(view.course, me.permissions),
  ]);
  return (
    <CourseScreen
      {...shared}
      // Deleted between the reads: the course itself was asked for first.
      view={assigned?.kind === 'missing' ? assigned : view}
      assigned={assigned}
      learners={learners}
      content={content}
      counts={counts}
      mayRead={mayRead}
    />
  );
});
