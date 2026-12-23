import { learnerFailure, learnerPage, learnerTitle } from '../_guard/learner-page';
import { loadLearning } from '../_learning/load';
import { currentTheme } from '../_themes';

interface Props {
  searchParams: Promise<{ skill?: string | string[] }>;
}

export const generateMetadata = learnerTitle<Props>('Analytics');

export default learnerPage<Props>(async (_context, { searchParams }) => {
  const { skill: asked } = await searchParams;
  const skill = typeof asked === 'string' ? asked : undefined;
  const learning = await loadLearning();
  if (!learning.ok) {
    return learnerFailure(learning.failure);
  }
  const { Analytics } = currentTheme();
  // The key starts the page again when the address asks for another skill.
  return <Analytics key={skill ?? ''} learning={learning.data} skill={skill} />;
});
