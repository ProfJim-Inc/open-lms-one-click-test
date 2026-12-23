'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, type FormEvent, type JSX, type RefObject } from 'react';
import { Form } from '../_form/styles';
import { FromLibrary } from '../_library/pick/FromLibrary';
import { PACKAGE_COPY as P } from '../_package/package-copy';
import type { PackageUpload } from '../_package/usePackageUpload';
import { isCourseFull, isModuleFull } from './changes';
import { draftOf, type Draft, type DraftItem, type DraftModule } from './draft';
import { EDITOR_COPY as C, LIMIT_COPY } from './editor-copy';
import * as S from './editor-styles';
import { ItemFields } from './ItemFields';
import { ModuleField } from './ModuleField';
import { SourceTabs, usePicking, type Picking } from './NewSource';
import { PackagePart, useClosing } from './PackagePart';
import { useItemForm, type ItemForm } from './useItemForm';
import { inModule, usePackageItem, type PackageHost } from './usePackageItem';

export interface ItemDialogProps {
  draft: Draft;
  /** The module it is in, or goes to. */
  module: DraftModule;
  /** The item to change, or null for a new one. */
  item: DraftItem | null;
  onSave: (item: DraftItem, module: DraftModule) => void;
  packages: PackageHost;
  /** Another module was chosen, or this one got its id. */
  onInto: (moduleKey: string) => void;
  /** A package was uploaded, and is stored as this item. */
  onUploaded: (item: DraftItem, module: DraftModule) => void;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}

interface ActionsProps {
  formId: string;
  form: ItemForm;
  isNew: boolean;
  isFull: boolean;
  upload: PackageUpload;
  /** The library is open: each of its items has a button of its own. */
  isPicking: boolean;
  onClose: () => void;
}

function submitLabel({ form, isNew }: Pick<ActionsProps, 'form' | 'isNew'>): string {
  if (!isNew) {
    return C.save;
  }
  return form.isFresh ? C.added : C.add;
}

type PackageActionsProps = Pick<ActionsProps, 'upload' | 'onClose'>;

/** Choosing a file starts the upload, so there is no button for that. */
function PackageActions({ upload, onClose }: PackageActionsProps): JSX.Element {
  const isDone = upload.stage.kind === 'done';
  return (
    <>
      <Button variant="tertiary" onClick={isDone ? upload.again : onClose}>
        {isDone ? C.another : C.cancel}
      </Button>
      {isDone ? <Button onClick={onClose}>{C.done}</Button> : null}
    </>
  );
}

function Actions(props: ActionsProps): JSX.Element {
  const { formId, form, isNew, isFull, upload, isPicking, onClose } = props;
  if (form.what === 'package' && !isPicking) {
    return <PackageActions upload={upload} onClose={onClose} />;
  }
  return (
    <>
      <Button variant="tertiary" onClick={onClose}>
        {form.added.length > 0 ? C.done : C.cancel}
      </Button>
      {isPicking ? null : (
        <Button type="submit" form={formId} disabled={isNew && isFull}>
          {submitLabel({ form, isNew })}
        </Button>
      )}
    </>
  );
}

const limitOf = (draft: Draft, module: DraftModule): string | null => {
  if (isCourseFull(draft)) {
    return LIMIT_COPY.course;
  }
  return isModuleFull(module) ? LIMIT_COPY.module : null;
};

type NewItemProps = Pick<ItemDialogProps, 'draft' | 'module' | 'onInto'> & {
  form: ItemForm;
  limit: string | null;
};

/** What only a new item has: where it goes, and what was said about the last one. */
function NewItem({ draft, module, form, limit, onInto }: NewItemProps): JSX.Element {
  return (
    <>
      {draft.length > 1 ? <ModuleField draft={draft} value={module.key} onChange={onInto} /> : null}
      <S.Soft role="status">{limit ?? form.added.at(-1) ?? ''}</S.Soft>
    </>
  );
}

/** The upload of a new item. Its module may have no id before it. */
function useNewPackage(props: ItemDialogProps): PackageUpload {
  const { draft, module, packages, onInto, onUploaded, onClose } = props;
  return usePackageItem({
    host: packages,
    has: 'nothing',
    place: inModule(draft, module),
    onPlaced: onInto,
    onAdded: (itemId, stored) => {
      const home = draftOf(stored).find(({ items }) => items.some(({ id }) => id === itemId));
      const item = home?.items.find(({ id }) => id === itemId);
      if (item && home) {
        onUploaded(item, home);
      }
    },
    onClose,
  });
}

type BodyProps = ItemDialogProps & {
  form: ItemForm;
  upload: PackageUpload;
  limit: string | null;
  picking: Picking;
};

/** What is typed or uploaded, or for a package on its way how far that is. */
function Typed(props: BodyProps): JSX.Element {
  const { item, form, upload, limit, packages } = props;
  const isAsking = upload.stage.kind === 'choosing';
  const hasRoom = limit === null || !isAsking;
  return (
    <>
      {isAsking ? <ItemFields form={form} item={item} /> : null}
      {isAsking && item === null ? <NewItem {...props} /> : null}
      {form.what === 'package' && hasRoom ? (
        <PackagePart upload={upload} lead={P.itemAdd} note={packages.note} />
      ) : null}
    </>
  );
}

/** A new item is picked from the library or typed. Once a package is on its way there is no choice. */
function Body(props: BodyProps): JSX.Element {
  const { item, upload, limit, picking } = props;
  if (item !== null || upload.stage.kind !== 'choosing') {
    return <Typed {...props} />;
  }
  const isLibrary = picking.source === 'library';
  return (
    <SourceTabs picking={picking}>
      {isLibrary ? <NewItem {...props} /> : <Typed {...props} />}
      {/* Only hidden, so the search is still there after a look at the other tab. */}
      <div hidden={!isLibrary}>
        <FromLibrary onAdd={picking.pick} added={picking.added} isFull={limit !== null} />
      </div>
    </SourceTabs>
  );
}

/** Asks for an item, or changes one. After "Add" it stays open for the next. */
export function ItemDialog(props: ItemDialogProps): JSX.Element {
  const { draft, module, item, onSave } = props;
  const formId = useId();
  const upload = useNewPackage(props);
  const { close, question, isIdle, isSaving } = useClosing(upload, props.onClose);
  const save = (next: DraftItem) => onSave(next, module);
  const form = useItemForm({ draft, item, into: module.title, onSave: save });
  const picking = usePicking({ draft, form, onSave: save });
  const isNew = item === null;
  const isPicking = isNew && picking.source === 'library' && upload.stage.kind === 'choosing';
  const limit = isNew ? limitOf(draft, module) : null;
  const isFull = limit !== null;
  const actions = { formId, form, isNew, upload, isPicking, isFull, onClose: close };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.what !== 'package' && !isPicking) {
      form.submit();
    }
  };
  return (
    <>
      <Dialog
        open
        dividers
        busy={isSaving}
        title={isNew ? C.addTitle : C.changeTitle}
        description={isNew ? C.addTo(module.title) : undefined}
        onClose={close}
        returnFocus={props.returnFocus}
        actions={isIdle ? <Actions {...actions} /> : undefined}
      >
        <Form id={formId} noValidate data-in-dialog onSubmit={submit}>
          <Body {...props} {...{ form, upload, limit, picking }} />
        </Form>
      </Dialog>
      {question}
    </>
  );
}
