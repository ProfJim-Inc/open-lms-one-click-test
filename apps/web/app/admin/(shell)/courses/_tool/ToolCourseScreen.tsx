'use client';

import { Breadcrumbs, EmptyState, ExpandIcon, PageHeader } from '@open-lms/maker-ui';
import { useEffect, useState, type JSX } from 'react';
import { ActionLink, Card, ShellLink } from '../../../_ui/parts';
import { EMPTY_FORM } from '../_form/course-form';
import { Page } from '../_form/styles';
import { CoursesProblem } from '../_list/CoursesProblem';
import { COURSES_PATH } from '../_list/list-state';
import { carriedFrom, forgetCarried } from './carried';
import type { ToolChoice, ToolChoicesView } from './load';
import { backTo } from './paths';
import { TOOL_COPY as C } from './tool-copy';
import { ToolCourseForm } from './ToolCourseForm';

export interface ToolCourseScreenProps {
  view: ToolChoicesView;
  /** The tool the page was opened for, as the address has it. */
  asked: string | null;
  /** It was opened from a new course, whose name and details then come along. */
  isFromNew: boolean;
  /** Whose course it is, so nobody else gets what was typed. */
  owner: string;
  categories?: readonly string[];
}

const TRAIL = [{ label: 'Courses', href: COURSES_PATH }, { label: C.title }];

function chosenOf(tools: readonly ToolChoice[], asked: string | null): string | null {
  if (asked !== null) {
    return tools.find(({ id }) => id === asked)?.id ?? null;
  }
  const [only, ...others] = tools;
  return others.length === 0 ? (only?.id ?? null) : null;
}

type FormProps = Omit<ToolCourseScreenProps, 'view'> & { tools: readonly ToolChoice[] };

function CourseOfTool({ tools, asked, isFromNew, owner, categories }: FormProps): JSX.Element {
  const [carried, setCarried] = useState<ReturnType<typeof carriedFrom>>(null);
  // After the first draw, as the server cannot know what the tab kept.
  useEffect(() => {
    if (isFromNew) {
      setCarried(carriedFrom(owner));
    }
  }, [isFromNew, owner]);
  const chosen = chosenOf(tools, asked);
  return (
    <ToolCourseForm
      key={carried ? 'carried' : 'empty'}
      tools={tools}
      chosen={chosen}
      isGone={asked !== null && chosen === null}
      initial={carried ?? EMPTY_FORM}
      categories={categories}
      cancelHref={backTo(isFromNew) ?? COURSES_PATH}
      onSaved={() => (carried ? forgetCarried(owner, carried) : undefined)}
    />
  );
}

function Body({ view, ...form }: ToolCourseScreenProps): JSX.Element {
  if (view.kind === 'problem') {
    return <CoursesProblem problem={view.problem} />;
  }
  if (view.tools.length > 0) {
    return <CourseOfTool {...form} tools={view.tools} />;
  }
  return (
    <Card>
      <EmptyState
        icon={<ExpandIcon />}
        title={C.noneTitle}
        body={C.noneBody}
        action={<ActionLink href={COURSES_PATH}>{C.back}</ActionLink>}
      />
    </Card>
  );
}

/** Makes a course that opens an outside tool. It is saved as a draft and published from there. */
export function ToolCourseScreen(props: ToolCourseScreenProps): JSX.Element {
  return (
    <Page>
      <PageHeader
        title={C.title}
        description={C.lead}
        breadcrumbs={<Breadcrumbs items={TRAIL} linkComponent={ShellLink} />}
      />
      <Body {...props} />
    </Page>
  );
}
