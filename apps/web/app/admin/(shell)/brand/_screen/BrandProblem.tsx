'use client';

import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { ListProblem } from '../../../_list/problem';
import { ProblemCard } from '../../../_list/ProblemCard';
import { Eyebrow } from '../../../_ui/home-styles';
import { PageStack } from '../../../_ui/parts';
import { COPY } from './copy';

/** The saved brand could not be read, so there is nothing safe to change. */
export function BrandProblem(props: { path: string; problem: ListProblem }): JSX.Element {
  return (
    <PageStack>
      <PageHeader breadcrumbs={<Eyebrow>{COPY.eyebrow}</Eyebrow>} title={COPY.title} />
      <ProblemCard rows="brand settings" clearHref={props.path} problem={props.problem} />
    </PageStack>
  );
}
