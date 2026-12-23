import type { JSX } from 'react';
import { LearnerStateScreen } from '../../(learner)/_ui/LearnerMessage';
import type { MessageKind } from '../../(learner)/_ui/state-copy';
import type { SignInProblem } from '../../_auth/answers';
import { SIGN_IN_PATH } from '../../_auth/session';

const KINDS: Readonly<Record<SignInProblem, MessageKind>> = {
  failed: 'sign_in_failed',
  unavailable: 'sign_in_unavailable',
  not_configured: 'sign_in_not_configured',
};

export const metadata = { title: 'Sign in' };

/** Why sign-in did not finish, with a way to start again. */
export default async function SignInProblemPage(props: {
  searchParams: Promise<{ reason?: string | string[] }>;
}): Promise<JSX.Element> {
  const { reason } = await props.searchParams;
  const known = typeof reason === 'string' && Object.hasOwn(KINDS, reason);
  const kind = KINDS[known ? (reason as SignInProblem) : 'failed'];
  return <LearnerStateScreen kind={kind} signInPath={SIGN_IN_PATH} signOutPath={null} />;
}
