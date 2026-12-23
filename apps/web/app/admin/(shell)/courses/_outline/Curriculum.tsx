'use client';

import type { JSX, ReactNode } from 'react';
import { kindLabel } from '../_copy/courses';
import type { CurriculumItem, CurriculumModule } from './course-modules';
import { KindIcon } from './KindIcon';
import { EmptyModule } from './module-styles';
import { NewTabName } from './NewTabName';
import * as S from './outline-styles';

const COPY = {
  empty: 'Nothing in this course yet.',
  emptyModule: 'Nothing in this module yet.',
  newTab: ' (opens in a new tab)',
} as const;

const itemsText = (count: number): string => (count === 1 ? '1 item' : `${count} items`);

function Item({ item }: { item: CurriculumItem }): JSX.Element {
  const type = kindLabel(item.kind);
  return (
    <S.Item>
      <KindIcon kind={item.kind} />
      <S.ItemText>
        {item.href ? (
          <S.ItemLink
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${item.name}${COPY.newTab}`}
          >
            <NewTabName name={item.name} />
          </S.ItemLink>
        ) : (
          <S.ItemName>{item.name}</S.ItemName>
        )}
        {item.description ? <S.Soft>{item.description}</S.Soft> : null}
        <S.Soft>
          <S.TypeInLine>{type} · </S.TypeInLine>
          {item.about}
        </S.Soft>
      </S.ItemText>
      <S.TypeColumn>{type}</S.TypeColumn>
    </S.Item>
  );
}

function ModuleHead({ title, place, count }: { title: string; place: number; count: number }) {
  return (
    <S.ModuleHead>
      <S.ModuleName>
        <S.ModulePlace>Module {place}</S.ModulePlace>
        {title}
      </S.ModuleName>
      <S.Soft>{itemsText(count)}</S.Soft>
    </S.ModuleHead>
  );
}

export interface CurriculumProps {
  modules: readonly CurriculumModule[];
  /** The id of the heading that names it. */
  labelledBy: string;
  /** Said in place of the modules when they are not known. */
  problem?: ReactNode;
}

/** What the course is made of: one card for each module, with its items in order. */
export function Curriculum({ modules, labelledBy, problem }: CurriculumProps): JSX.Element {
  return (
    <S.Modules aria-labelledby={labelledBy}>
      {problem}
      {modules.length === 0 && !problem ? (
        <S.Empty>
          <S.Soft>{COPY.empty}</S.Soft>
        </S.Empty>
      ) : null}
      {modules.map(({ key, title, items }, index) => (
        <S.Module key={key}>
          {title === null ? null : (
            <ModuleHead title={title} place={index + 1} count={items.length} />
          )}
          <S.Items>
            {items.map((item) => (
              <Item key={item.key} item={item} />
            ))}
          </S.Items>
          {items.length === 0 ? <EmptyModule>{COPY.emptyModule}</EmptyModule> : null}
        </S.Module>
      ))}
    </S.Modules>
  );
}
