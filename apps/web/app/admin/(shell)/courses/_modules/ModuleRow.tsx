'use client';

import { MAX_TITLE_LENGTH } from '@open-lms/contracts';
import { Button, Menu, PlusIcon, type MenuEntry } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { UNTITLED, type DraftModule } from './draft';
import { EDITOR_COPY as C, LIMIT_COPY } from './editor-copy';
import * as S from './editor-styles';
import { Grip } from './Grip';
import { dropOf, ItemRow, liftOf, type RowProps } from './ItemRow';
import { isModuleFull } from './changes';

export interface ModuleRowProps extends RowProps {
  module: DraftModule;
  /** Its number, from 1. */
  place: number;
  /** How many modules there are. */
  count: number;
  /** The course holds all it can. */
  isCourseFull: boolean;
}

function entriesOf({ module, place, count, editor }: ModuleRowProps): MenuEntry[] {
  const isOnly = count === 1 && module.items.length === 0;
  const move = (index: number) => editor.moveModule(module, index);
  return [
    { id: 'up', label: C.up, disabled: place === 1, onSelect: () => move(place - 2) },
    { id: 'down', label: C.down, disabled: place === count, onSelect: () => move(place) },
    { kind: 'divider', id: 'removing' },
    {
      id: 'remove',
      label: C.remove,
      danger: true,
      disabled: isOnly,
      onSelect: () => editor.startRemoveModule(module),
    },
  ];
}

function NameField({ module, place, editor, busy }: ModuleRowProps): JSX.Element {
  const { key, title } = module;
  return (
    <S.NameField
      data-name={key}
      aria-label={C.moduleName(place)}
      value={title}
      maxLength={MAX_TITLE_LENGTH}
      autoComplete="off"
      disabled={busy}
      onChange={(event) => editor.renameModule(key, event.target.value)}
      onBlur={() => (title.trim() === '' ? editor.renameModule(key, UNTITLED) : undefined)}
    />
  );
}

interface AddButtonProps {
  variant: 'primary' | 'secondary';
  row: ModuleRowProps;
}

function AddButton({ variant, row }: AddButtonProps): JSX.Element {
  const { module, editor, busy, isCourseFull } = row;
  return (
    <Button
      variant={variant}
      startIcon={<PlusIcon />}
      aria-label={C.addItemTo(module.title.trim() || UNTITLED)}
      disabled={busy || isCourseFull || isModuleFull(module)}
      onClick={() => editor.ask({ kind: 'add', moduleKey: module.key })}
    >
      {C.addItem}
    </Button>
  );
}

function Nothing(row: ModuleRowProps): JSX.Element {
  return (
    <S.Empty {...dropOf(row.mark, row.module.key)}>
      <S.EmptyIcon size={44}>
        <PlusIcon />
      </S.EmptyIcon>
      <S.EmptyTitle>{C.emptyTitle}</S.EmptyTitle>
      <S.Soft>{C.emptyBody}</S.Soft>
      <AddButton variant="primary" row={row} />
    </S.Empty>
  );
}

function Items(row: ModuleRowProps): JSX.Element {
  const { module, place } = row;
  const isFull = isModuleFull(module);
  return (
    <>
      <S.Items aria-label={C.moduleLabel(place, module.title)}>
        {module.items.map((item) => (
          <ItemRow key={item.key} {...row} item={item} />
        ))}
      </S.Items>
      {isFull ? <S.Soft>{LIMIT_COPY.module}</S.Soft> : null}
      <S.FootAdd>
        <AddButton variant="secondary" row={row} />
      </S.FootAdd>
    </>
  );
}

/** One module: its name, its items in order, and what can be done with it. */
export function ModuleRow(props: ModuleRowProps): JSX.Element {
  const { module, place, start, drag, mark, busy } = props;
  const { key, items } = module;
  const title = module.title.trim() || UNTITLED;
  const isEmpty = items.length === 0;
  const isTarget = mark?.key === key && mark.side !== 'inside';
  return (
    <S.Module data-module={key} {...(isTarget ? dropOf(mark, key) : {})}>
      <S.ModuleCard {...liftOf(drag, key)}>
        <S.Head>
          <Grip of="module" onGrab={(event) => start(event, { of: 'module', key })} />
          <S.Place>{C.module(place)}</S.Place>
          <NameField {...props} />
          <S.HeadAdd>{isEmpty ? null : <AddButton variant="secondary" row={props} />}</S.HeadAdd>
          <span data-menu={key}>
            <Menu label={C.moduleActions(place, title)} items={entriesOf(props)} disabled={busy} />
          </span>
        </S.Head>
        {isEmpty ? <Nothing {...props} /> : <Items {...props} />}
      </S.ModuleCard>
    </S.Module>
  );
}
