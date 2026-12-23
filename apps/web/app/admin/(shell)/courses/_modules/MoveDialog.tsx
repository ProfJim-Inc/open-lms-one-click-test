'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, useState, type JSX, type RefObject } from 'react';
import { Form } from '../_form/styles';
import { isModuleFull } from './changes';
import type { Draft, DraftItem, DraftModule } from './draft';
import { EDITOR_COPY as C } from './editor-copy';
import { isSearched, ModuleField } from './ModuleField';

export interface MoveDialogProps {
  draft: Draft;
  item: DraftItem;
  /** The module it is in now. */
  module: DraftModule;
  onMove: (to: DraftModule) => void;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}

/** Asks which module an item goes to. It lands at the end of it. */
export function MoveDialog(props: MoveDialogProps): JSX.Element {
  const { draft, item, module, onMove, onClose, returnFocus } = props;
  const formId = useId();
  const others = draft.filter((one) => one.key !== module.key && !isModuleFull(one));
  const [into, setInto] = useState(others[0]?.key ?? null);
  const to = others.find(({ key }) => key === into);
  return (
    <Dialog
      open
      // One choice is a question. With a field to type in, the keyboard needs the whole screen.
      phone={isSearched(draft) ? 'full' : 'sheet'}
      title={C.moveTitle}
      description={item.title}
      onClose={onClose}
      returnFocus={returnFocus}
      actions={
        <>
          <Button variant="tertiary" onClick={onClose}>
            {C.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={!to}>
            {C.move}
          </Button>
        </>
      }
    >
      <Form
        id={formId}
        data-in-dialog
        onSubmit={(event) => {
          event.preventDefault();
          if (to) {
            onMove(to);
          }
        }}
      >
        <ModuleField draft={draft} value={into} onChange={setInto} without={module.key} />
      </Form>
    </Dialog>
  );
}
