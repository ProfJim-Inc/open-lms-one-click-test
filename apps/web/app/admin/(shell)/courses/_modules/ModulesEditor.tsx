'use client';

import { Button, PlusIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { Asked } from './Asked';
import { canAddModule, isCourseFull, type Change } from './changes';
import type { Draft } from './draft';
import { markOf } from './drop';
import { EDITOR_COPY as C, LIMIT_COPY } from './editor-copy';
import * as S from './editor-styles';
import { ModuleRow } from './ModuleRow';
import { useDrag } from './useDrag';
import { useEditor } from './useEditor';
import type { PackageHost } from './usePackageItem';

export interface ModulesEditorProps {
  draft: Draft;
  apply: (change: Change) => void;
  /** What the page does so that a package can go into a module. */
  packages: PackageHost;
  busy: boolean;
}

interface FootProps {
  draft: Draft;
  busy: boolean;
  onAdd: () => void;
}

/** "New module", or why there can be no more. */
function Foot({ draft, busy, onAdd }: FootProps): JSX.Element {
  const canAdd = canAddModule(draft);
  return (
    <S.Foot>
      <Button
        variant="tertiary"
        startIcon={<PlusIcon />}
        disabled={busy || !canAdd}
        onClick={onAdd}
      >
        {C.newModule}
      </Button>
      {canAdd ? null : <S.Soft>{LIMIT_COPY.modules}</S.Soft>}
      {isCourseFull(draft) ? <S.Soft>{LIMIT_COPY.course}</S.Soft> : null}
    </S.Foot>
  );
}

/** The modules of a course and the items in them, to add, name, move and remove. */
export function ModulesEditor(props: ModulesEditorProps): JSX.Element {
  const { draft, apply, packages, busy } = props;
  const editor = useEditor(draft, apply);
  const { drag, start } = useDrag(editor.list, editor.drop);
  const shared = {
    editor,
    drag,
    mark: drag ? markOf(draft, drag) : null,
    start: busy ? () => undefined : start,
    hasOthers: draft.length > 1,
    isCourseFull: isCourseFull(draft),
    busy,
  };
  return (
    <S.Editor aria-label={C.editor}>
      <S.Modules ref={editor.list} data-dragging={drag ? true : undefined}>
        {draft.map((module, index) => (
          <ModuleRow
            key={module.key}
            module={module}
            place={index + 1}
            count={draft.length}
            {...shared}
          />
        ))}
      </S.Modules>
      <Foot draft={draft} busy={busy} onAdd={editor.addModule} />
      <VisuallyHidden role="status">{editor.said}</VisuallyHidden>
      <Asked {...{ draft, editor, packages }} />
    </S.Editor>
  );
}
