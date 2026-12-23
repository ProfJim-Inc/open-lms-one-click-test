'use client';

import { ArrowRightIcon, CopyButton, InlineCode, MakerIcon } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import { ActionLink } from '../../admin/_ui/parts';
import { RetryButton, StateActionButton, type AuthPaths } from '../../admin/_ui/StateActions';
import {
  Reference,
  ReferenceLabel,
  StateActions,
  StateBody,
  StateRoot,
  StateTile,
  StateTitle,
} from '../../admin/_ui/StateCard.styles';
import { takeStateFocus } from '../../admin/_ui/state-focus';
import { AnyLength, MidwayRoot } from '../_course/CourseView.styles';
import { MY_COURSES_PATH, MY_COURSES_TITLE } from './routes';
import {
  ERROR_BODY_WITH_REFERENCE,
  LEARNER_COPY,
  type LearnerAction,
  type LearnerCopy,
  type MessageKind,
} from './state-copy';

export interface LearnerMessageProps extends AuthPaths {
  kind: MessageKind;
  /** A reference support can look up, shown with a copy button. */
  requestId?: string | null;
  /** What "Try again" does. Left out, it asks the server for the page again. */
  onRetry?: () => void;
  /** The course to go back to, when it can still be opened. */
  course?: { title: string; href: string };
}

function ActionButton(props: { action: LearnerAction } & Omit<LearnerMessageProps, 'kind'>) {
  const { action, onRetry, course, signInPath, signOutPath } = props;
  if (action === 'my_courses') {
    return (
      <ActionLink href={course?.href ?? MY_COURSES_PATH}>
        <AnyLength>Back to {course?.title ?? MY_COURSES_TITLE}</AnyLength>
        <ArrowRightIcon />
      </ActionLink>
    );
  }
  if (action === 'retry') {
    return <RetryButton onRetry={onRetry} />;
  }
  return <StateActionButton action={action} signInPath={signInPath} signOutPath={signOutPath} />;
}

/** The steps that can really be taken: sign-in and sign-out only once their routes exist. */
export function learnerActions(copy: LearnerCopy, paths: AuthPaths): LearnerAction[] {
  return copy.actions.filter(
    (action) =>
      !(action === 'sign_in' && paths.signInPath === null) &&
      !(action === 'sign_out' && paths.signOutPath === null),
  );
}

function ReferenceRow({ value }: { value: string }): JSX.Element {
  return (
    <Reference>
      <span>
        <ReferenceLabel>Reference </ReferenceLabel>
        <InlineCode size="md">{value}</InlineCode>
      </span>
      <CopyButton size="sm" text={value} label="Copy reference" />
    </Reference>
  );
}

function Actions({ children }: { children: ReactNode[] }): JSX.Element | null {
  return children.length > 0 ? <StateActions data-steps>{children}</StateActions> : null;
}

/** Why something in the learner area cannot be shown, in plain words, with what to do next. */
export function LearnerMessage(props: LearnerMessageProps): JSX.Element {
  const { kind, requestId, ...rest } = props;
  const copy = LEARNER_COPY[kind];
  // This one's own words already say who to give the reference to.
  const body = requestId && kind !== 'not_configured' ? ERROR_BODY_WITH_REFERENCE : copy.body;
  return (
    <StateRoot data-message>
      <StateTile aria-hidden="true">
        <MakerIcon name={copy.icon} size={24} />
      </StateTile>
      <StateTitle>{copy.title}</StateTitle>
      <StateBody>{body}</StateBody>
      {requestId ? <ReferenceRow value={requestId} /> : null}
      <Actions>
        {learnerActions(copy, rest).map((action) => (
          <ActionButton key={action} action={action} {...rest} />
        ))}
      </Actions>
    </StateRoot>
  );
}

/** A state in place of every page. It takes focus when it replaces a page that had it. */
export function LearnerStateScreen(props: LearnerMessageProps): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeStateFocus()) {
      root.current?.focus();
    }
  }, []);
  return (
    <MidwayRoot ref={root} tabIndex={-1}>
      <LearnerMessage {...props} />
    </MidwayRoot>
  );
}
