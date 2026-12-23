import 'server-only';
import type { ReactNode } from 'react';
import type { ApiFailure } from '../../_api/call';
import type { Me } from '../../_api/me';
import { SIGN_IN_PATH, SIGN_OUT_PATH } from '../../_auth/session';
import { nameOf } from '../../admin/_guard/shell-data';
import { tabTitle } from '../_home/brand';
import { LearnerMessage } from '../_ui/LearnerMessage';
import { StaleLearnerState } from '../_ui/StaleLearnerState';
import { LEARNER_COPY } from '../_ui/state-copy';
import { decideLearner, stateOfFailure, type LearnerState } from './decide';
import { loadLearner } from './who';

export interface LearnerPageContext {
  me: Me;
  /** The person's display name, else their email. */
  name: string;
}

type Render<P> = (context: LearnerPageContext, props: P) => ReactNode | Promise<ReactNode>;

function refused(state: LearnerState): ReactNode {
  return (
    <StaleLearnerState
      kind={state.kind}
      requestId={state.requestId}
      signInPath={SIGN_IN_PATH}
      signOutPath={SIGN_OUT_PATH}
    />
  );
}

/** A failed call for a page's data, as the page that says why. */
export function learnerFailure(failure: ApiFailure): ReactNode {
  return refused(stateOfFailure(failure));
}

/**
 * Declares a learner page. Every page under `app/(learner)` is exported through this, so none
 * can render before `/me` says the person is signed in. The layout checks too, but Next.js does
 * not run a layout again when moving between pages.
 */
export function learnerPage<P = object>(render: Render<P>) {
  return async function LearnerPage(props: P): Promise<ReactNode> {
    const decision = decideLearner(await loadLearner());
    if (decision.kind === 'state') {
      return refused(decision.state);
    }
    return render({ me: decision.me, name: nameOf(decision.me) }, props);
  };
}

const NOT_FOUND_TITLE = 'Page not found';

/** The page for an address nothing lives at: the same check first, then "not found". */
export function learnerNotFoundPage() {
  return learnerPage(() => (
    <LearnerMessage kind="page_not_found" signInPath={SIGN_IN_PATH} signOutPath={SIGN_OUT_PATH} />
  ));
}

/**
 * The browser-tab title of a page, as its `generateMetadata`. It goes through the same check,
 * so a page's name, or a course's, is only shown to a person who is signed in. Pass null for the
 * page of an address nothing lives at.
 */
export function learnerTitle<P = object>(name: string | null | ((props: P) => Promise<string>)) {
  return async function generateMetadata(props: P): Promise<{ title: string }> {
    const decision = decideLearner(await loadLearner());
    if (decision.kind === 'state') {
      return { title: tabTitle(LEARNER_COPY[decision.state.kind].title) };
    }
    const title = typeof name === 'function' ? await name(props) : name;
    return { title: tabTitle(title ?? NOT_FOUND_TITLE) };
  };
}
