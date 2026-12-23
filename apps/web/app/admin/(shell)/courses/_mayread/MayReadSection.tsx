'use client';

import { SectionCard } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { mayReadPath } from '../_course/model';
import { EditLink } from '../_outline/outline-styles';
import { CHANGE, TITLE, UNREAD } from './copy';
import { sharedText } from './fields';
import type { MayReadView } from './load';

export interface MayReadSectionProps {
  courseId: string;
  /** Nothing shows without it: the course is no coach or roleplay, or this person may not decide. */
  view: MayReadView | null | undefined;
}

/** One line on a coach's or roleplay's own page: what it may read about a learner. */
export function MayReadSection({ courseId, view }: MayReadSectionProps): JSX.Element | null {
  if (!view || view.kind === 'missing') {
    return null;
  }
  const change = (
    <EditLink href={mayReadPath(courseId)} aria-label={`${CHANGE} what it may read`}>
      {CHANGE}
    </EditLink>
  );
  return (
    <SectionCard
      title={TITLE}
      description={view.kind === 'item' ? sharedText(view.item.allowed) : UNREAD}
      actions={change}
    />
  );
}
