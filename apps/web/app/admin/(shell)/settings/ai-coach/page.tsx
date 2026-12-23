import { coachFromSettings } from '../../../../(learner)/_home/coach';
import { coachViewOf, readAiCoachToEdit } from '../../../../_api/ai-coach';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { problemOf } from '../../../_list/problem';
import { AiCoachProblem } from './_screen/AiCoachProblem';
import { AiCoachScreen } from './_screen/AiCoachScreen';

export const generateMetadata = adminTitle('ai-coach');

export default adminPage('ai-coach', async ({ entry }) => {
  const coach = await readAiCoachToEdit();
  if (!coach.ok) {
    return <AiCoachProblem entry={entry} problem={problemOf(coach)} />;
  }
  const { name, image, href } = coachFromSettings();
  const install = { name, picture: image, url: href };
  return <AiCoachScreen entry={entry} current={coachViewOf(coach.data)} install={install} />;
});
