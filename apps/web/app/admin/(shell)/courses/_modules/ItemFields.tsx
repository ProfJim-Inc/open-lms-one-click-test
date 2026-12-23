'use client';

import { MAX_ITEM_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from '@open-lms/contracts';
import { RadioGroup, TextArea, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { DoneFields, UrlField } from '../_form/CourseFields';
import { fieldId } from '../_form/useCourseForm';
import type { DraftItem } from './draft';
import { EDITOR_COPY as C } from './editor-copy';
import { hasAddress } from './item-form';
import type { ItemForm, What } from './useItemForm';

const KINDS: readonly { value: What; label: string }[] = [
  { value: 'link', label: C.link },
  { value: 'video', label: C.video },
  { value: 'package', label: C.package },
];

function KindField({ form, item }: ItemFieldsProps): JSX.Element {
  // An item that is there cannot become a package here: that takes an upload to its module.
  const options = item ? KINDS.filter(({ value }) => value !== 'package') : KINDS;
  return (
    <RadioGroup
      label={C.kind}
      options={options}
      value={form.what}
      disabled={item?.started ?? false}
      hint={item?.started ? C.kindFixed : undefined}
      onChange={(kind) => form.choose(KINDS.find(({ value }) => value === kind)?.value ?? 'link')}
    />
  );
}

function NameFields({ form, item }: ItemFieldsProps): JSX.Element {
  const { values, errors, set } = form;
  return (
    <>
      <TextField
        id={fieldId('title')}
        label={C.title}
        hint={item ? C.itemTitleHint : C.titleHint}
        maxLength={MAX_TITLE_LENGTH}
        value={values.title}
        error={errors.title}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextArea
        id={fieldId('description')}
        label={C.description}
        hint={C.descriptionHint}
        rows={2}
        maxLength={MAX_ITEM_DESCRIPTION_LENGTH}
        value={values.description}
        error={errors.description}
        onChange={(event) => set({ description: event.target.value })}
      />
    </>
  );
}

export interface ItemFieldsProps {
  form: ItemForm;
  /** The item to change, or null for a new one. */
  item: DraftItem | null;
}

/** What an item is, where it is, what it is called and when it is done. */
export function ItemFields(props: ItemFieldsProps): JSX.Element {
  const { form, item } = props;
  const { values, errors, set, what } = form;
  const fields = { values, errors, set, disabled: false };
  if (item && !hasAddress(item)) {
    return <NameFields {...props} />;
  }
  return (
    <>
      <KindField {...props} />
      {what === 'package' ? null : (
        <>
          <UrlField {...fields} />
          <NameFields {...props} />
          <DoneFields {...fields} />
        </>
      )}
    </>
  );
}
