'use client';

import { Breadcrumbs, EmptyState, PageHeader } from '@open-lms/maker-ui';
import { useState, type JSX, type ReactNode } from 'react';
import { ActionLink, Card, PageStack, ShellLink } from '../../../_ui/parts';
import { coursePath } from '../_course/model';
import { CoursesProblem } from '../_list/CoursesProblem';
import { COURSES_PATH } from '../_list/list-state';
import { ChangeSaid } from './ChangeSaid';
import * as C from './copy';
import { SENT_FIELDS, toolFieldsIn } from './fields';
import { FieldsCard } from './FieldsCard';
import type { AiItem, MayReadView } from './load';
import { useFieldChange } from './useFieldChange';

function Frame({ item, children }: { item?: AiItem; children: ReactNode }): JSX.Element {
  const course = item ? [{ label: item.title, href: coursePath(item.id) }] : [];
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            linkComponent={ShellLink}
            items={[{ label: 'Courses', href: COURSES_PATH }, ...course, { label: C.TITLE }]}
          />
        }
        title={C.TITLE}
        description={item ? C.introOf(item.kind) : undefined}
      />
      {children}
    </PageStack>
  );
}

function OneItem({ item }: { item: AiItem }): JSX.Element {
  const changes = useFieldChange(item);
  // Kept as the page opened, so a switch turned off stays in place and can be turned on again.
  const [toolFields] = useState(() => toolFieldsIn(item.allowed));
  return (
    <Frame item={item}>
      <FieldsCard {...C.LEARNER_CARD} fields={SENT_FIELDS} changes={changes} />
      {toolFields.length > 0 ? (
        <FieldsCard {...C.TOOLS_CARD} fields={toolFields} changes={changes} />
      ) : null}
      <ChangeSaid changes={changes} />
    </Frame>
  );
}

/** What one coach or roleplay may read about a learner, or why it cannot be shown. */
export function MayReadScreen({ view }: { view: MayReadView }): JSX.Element {
  if (view.kind === 'item') {
    return <OneItem key={view.item.id} item={view.item} />;
  }
  if (view.kind === 'problem') {
    return (
      <Frame>
        <CoursesProblem problem={view.problem} />
      </Frame>
    );
  }
  return (
    <Frame>
      <Card>
        <EmptyState
          title={C.MISSING.title}
          body={C.MISSING.body}
          action={<ActionLink href={COURSES_PATH}>{C.MISSING.back}</ActionLink>}
        />
      </Card>
    </Frame>
  );
}
