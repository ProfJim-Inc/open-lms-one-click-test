import { SIGN_IN_PATH, SIGN_OUT_PATH } from '../../../_auth/session';
import { learnerFailure, learnerPage, learnerTitle } from '../../_guard/learner-page';
import { loadUpskill } from '../../_learning/load';
import { currentTheme } from '../../_themes';
import { LearnerMessage } from '../../_ui/LearnerMessage';

interface Props {
  params: Promise<{ skillId: string }>;
}

export const generateMetadata = learnerTitle<Props>(async ({ params }) => {
  const result = await loadUpskill((await params).skillId);
  return (result.ok ? result.data?.title : undefined) ?? 'Skill';
});

export default learnerPage<Props>(async (_context, { params }) => {
  const result = await loadUpskill((await params).skillId);
  if (!result.ok) {
    return learnerFailure(result.failure);
  }
  const { Upskill } = currentTheme();
  return result.data ? (
    <Upskill upskill={result.data} />
  ) : (
    <LearnerMessage kind="page_not_found" signInPath={SIGN_IN_PATH} signOutPath={SIGN_OUT_PATH} />
  );
});
