import { ItemView } from '../../../../_course/ItemView';
import { placeOf } from '../../../../_course/outline-model';
import { readOutlineOnce } from '../../../../_course/read';
import { courseRefused, PATHS } from '../../../../_course/refused';
import { learnerPage, learnerTitle } from '../../../../_guard/learner-page';
import { currentTheme } from '../../../../_themes';

interface Props {
  params: Promise<{ courseId: string; itemId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const UNNAMED = 'Course';

export const generateMetadata = learnerTitle<Props>(async ({ params }) => {
  const { courseId, itemId } = await params;
  const result = await readOutlineOnce(courseId);
  return result.ok ? (placeOf(result.data, itemId)?.item.title ?? result.data.title) : UNNAMED;
});

// The page only reads. An item starts, and completes, on what the learner does on it.
export default learnerPage<Props>(async (_context, { params, searchParams }) => {
  const { courseId, itemId } = await params;
  const result = await readOutlineOnce(courseId);
  if (!result.ok) {
    return courseRefused(result.failure);
  }
  const openFailed = (await searchParams).open === 'failed';
  const { Panel } = currentTheme();
  return (
    <Panel>
      <ItemView
        key={itemId}
        outline={result.data}
        itemId={itemId}
        paths={PATHS}
        openFailed={openFailed}
      />
    </Panel>
  );
});
