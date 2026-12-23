'use client';

import { Menu, type MenuEntry } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { kindLabel } from '../_copy/courses';
import { readableTime } from '../_course/facts';
import { KindIcon } from '../_outline/KindIcon';
import { isPackage, type DraftItem, type DraftModule } from './draft';
import type { Drag, Mark } from './drop';
import { EDITOR_COPY as C } from './editor-copy';
import * as S from './editor-styles';
import { Grip } from './Grip';
import { addressName } from './item-form';
import type { Dragging } from './useDrag';
import type { Editor } from './useEditor';

/** What a row and its module both need. */
export interface RowProps {
  editor: Editor;
  start: Dragging['start'];
  drag: Drag | null;
  mark: Mark | null;
  /** Whether there is another module to move an item to. */
  hasOthers: boolean;
  /** While it is being saved, what was sent stays as it is. */
  busy: boolean;
}

/** How far what is dragged has moved, or nothing for a row that stays. */
export const liftOf = (drag: Drag | null, key: string) =>
  drag?.key === key
    ? { 'data-lifted': true, style: { transform: `translateY(${drag.shift}px)` } }
    : {};
export const dropOf = (mark: Mark | null, key: string) =>
  mark?.key === key ? { 'data-drop': mark.side } : {};

function lengthOf({ content }: DraftItem): string {
  if (content.kind !== 'video') {
    return '';
  }
  return content.durationSeconds === null ? C.noLength : readableTime(content.durationSeconds);
}

/** The site it is on. An item without a title of its own is called by its address already. */
function siteOf({ title, content }: DraftItem): string {
  const site =
    'url' in content && content.url !== null ? (addressName(content.url).split('/')[0] ?? '') : '';
  return title.startsWith(site) ? '' : site;
}

/** What is said about it: the length of a video, and its description or where it is. */
const aboutItem = (item: DraftItem): string =>
  [lengthOf(item), item.description ?? siteOf(item)].filter(Boolean).join(' · ');

interface ItemRowProps extends RowProps {
  item: DraftItem;
  module: DraftModule;
}

function entriesOf({ item, module, editor, hasOthers }: ItemRowProps): MenuEntry[] {
  const at = module.items.indexOf(item);
  const move = (index: number) => editor.moveItem(item, { moduleKey: module.key, index });
  const askReplace = () => editor.ask({ kind: 'replace', key: item.key });
  const replace: MenuEntry[] = isPackage(item.content)
    ? [{ id: 'replace', label: C.replace, onSelect: askReplace }]
    : [];
  const isLast = at === module.items.length - 1;
  return [
    {
      id: 'change',
      label: C.change,
      onSelect: () => editor.ask({ kind: 'change', key: item.key }),
    },
    ...replace,
    { kind: 'divider', id: 'moving' },
    { id: 'up', label: C.up, disabled: at === 0, onSelect: () => move(at - 1) },
    { id: 'down', label: C.down, disabled: isLast, onSelect: () => move(at + 1) },
    {
      id: 'elsewhere',
      label: C.elsewhere,
      disabled: !hasOthers,
      onSelect: () => editor.ask({ kind: 'move', key: item.key }),
    },
    { kind: 'divider', id: 'removing' },
    {
      id: 'remove',
      label: C.remove,
      danger: true,
      onSelect: () => editor.startRemoveItem(item),
    },
  ];
}

/** One item of a module, with everything that can be done with it in its menu. */
export function ItemRow(props: ItemRowProps): JSX.Element {
  const { item, start, drag, mark, busy } = props;
  const about = aboutItem(item);
  const type = kindLabel(item.content.kind);
  return (
    <S.Item data-item={item.key} {...liftOf(drag, item.key)} {...dropOf(mark, item.key)}>
      <Grip of="item" onGrab={(event) => start(event, { of: 'item', key: item.key })} />
      <S.ItemIcon>
        <KindIcon kind={item.content.kind} />
      </S.ItemIcon>
      <S.ItemText>
        <S.ItemName>{item.title}</S.ItemName>
        <S.Soft>
          <S.TypeInLine>{about ? `${type} · ` : type}</S.TypeInLine>
          {about}
        </S.Soft>
      </S.ItemText>
      <S.TypeColumn>{type}</S.TypeColumn>
      <span data-menu={item.key}>
        <Menu label={C.itemActions(item.title)} items={entriesOf(props)} disabled={busy} />
      </span>
    </S.Item>
  );
}
