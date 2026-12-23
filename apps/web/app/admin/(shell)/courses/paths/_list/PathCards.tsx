'use client';

import { MediaCard, RowList } from '@open-lms/maker-ui';
import type { JSX, Ref } from 'react';
import { ShellLink } from '../../../../_ui/parts';
import { Frame } from '../../_assigned/styles';
import { useCoursePicture } from '../../_cover/useCoursePicture';
import * as S from '../../_list/styles';
import { changedText, coursesText, PATHS_COPY as C } from '../_copy/paths';
import { pathHref, pathReportHref } from './list-state';
import type { PathCard } from './load';
import { WideText } from './styles';

function Tile({ path }: { path: PathCard }): JSX.Element {
  const { id, title, courseCount, updatedAt } = path;
  return (
    <MediaCard
      image={useCoursePicture({ title, thumbnailUrl: null })}
      title={title}
      label={courseCount === undefined ? undefined : coursesText(courseCount)}
      meta={updatedAt === undefined ? undefined : <WideText>{changedText(updatedAt)}</WideText>}
      href={pathHref(id)}
      linkComponent={ShellLink}
    />
  );
}

export interface PathCardsProps<Element extends HTMLElement> {
  paths: readonly PathCard[];
  busy: boolean;
  /** Takes focus after a page change. */
  ref: Ref<Element>;
}

export function PathCards({ paths, busy, ref }: PathCardsProps<HTMLUListElement>): JSX.Element {
  return (
    <S.Grid ref={ref} tabIndex={-1} aria-label={C.title} aria-busy={busy || undefined}>
      {paths.map((path) => (
        <li key={path.id}>
          <Tile path={path} />
        </li>
      ))}
    </S.Grid>
  );
}

/** The report's list: rows, as its list of courses has. */
export function PathRows({ paths, busy, ref }: PathCardsProps<HTMLUListElement>): JSX.Element {
  return (
    <Frame>
      <RowList
        ref={ref}
        tabIndex={-1}
        aria-label={C.title}
        aria-busy={busy || undefined}
        linkComponent={ShellLink}
        items={paths.map(({ id, title }) => ({ key: id, title, href: pathReportHref(id) }))}
      />
    </Frame>
  );
}
