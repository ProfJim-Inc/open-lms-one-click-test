'use client';

import { Checkbox, Notice, RadioGroup, TextArea, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as C from '../_copy/form';
import { NOTHING_SHARED } from '../_copy/screen';
import { keepsKey, type KeyKind, type ToolField } from '../_state/form';
import type { OutsideTool } from '../_state/tool';
import * as S from './styles';
import type { ToolForm } from './useToolForm';

// The contract's limits.
const NAME_LENGTH = 200;
const ADDRESS_LENGTH = 2048;
const KEY_LENGTH = 16_384;

const about = (form: ToolForm, field: ToolField) => ({
  id: form.idOf(field),
  label: C.FIELDS[field].label,
  hint: C.FIELDS[field].hint,
  error: form.wrong.includes(field) ? C.FIELDS[field].error : undefined,
  value: form.values[field],
  autoComplete: 'off',
});

type AddressField = Exclude<ToolField, 'name' | 'redirectUris' | 'keyText'>;

function AddressLine({ form, field }: { form: ToolForm; field: AddressField }): JSX.Element {
  return (
    <TextField
      {...about(form, field)}
      maxLength={ADDRESS_LENGTH}
      inputMode="url"
      autoCapitalize="none"
      spellCheck={false}
      onChange={(event) => form.set({ [field]: event.target.value })}
    />
  );
}

export interface ToolFieldsProps {
  form: ToolForm;
  tool: OutsideTool | null;
  sharesPersonData: boolean;
}

function KeyFields({ form, tool }: Omit<ToolFieldsProps, 'sharesPersonData'>): JSX.Element {
  const isPasted = form.values.keyKind === 'public_key';
  return (
    <>
      <RadioGroup
        label={C.KEY_KIND}
        options={C.KEY_KINDS}
        value={form.values.keyKind}
        onChange={(kind) => form.set({ keyKind: kind as KeyKind })}
      />
      {isPasted ? (
        <TextArea
          {...about(form, 'keyText')}
          hint={keepsKey(form.values, tool) ? C.KEEP_KEY : C.FIELDS.keyText.hint}
          rows={5}
          maxLength={KEY_LENGTH}
          spellCheck={false}
          onChange={(event) => form.set({ keyText: event.target.value })}
        />
      ) : (
        <AddressLine form={form} field="keyUrl" />
      )}
    </>
  );
}

function Privacy({ form, sharesPersonData }: Omit<ToolFieldsProps, 'tool'>): JSX.Element {
  const { allowedFields } = form.values;
  return (
    <S.Privacy>
      <S.Legend>{C.PRIVACY.title}</S.Legend>
      <S.Soft>{C.PRIVACY.always}</S.Soft>
      {sharesPersonData ? null : <Notice>{NOTHING_SHARED}</Notice>}
      {C.ALLOWED.map(({ field, label, description }) => (
        <Checkbox
          key={field}
          label={label}
          description={description}
          checked={allowedFields.includes(field)}
          onChange={(isAllowed) => {
            const others = allowedFields.filter((allowed) => allowed !== field);
            form.set({ allowedFields: isAllowed ? [...others, field] : others });
          }}
        />
      ))}
      <S.Soft>{C.PRIVACY.later}</S.Soft>
    </S.Privacy>
  );
}

/** What an admin copies from the tool, and what the tool may know. */
export function ToolFields({ form, tool, sharesPersonData }: ToolFieldsProps): JSX.Element {
  return (
    <>
      <TextField
        {...about(form, 'name')}
        maxLength={NAME_LENGTH}
        onChange={(event) => form.set({ name: event.target.value })}
      />
      <AddressLine form={form} field="loginUrl" />
      <AddressLine form={form} field="targetLinkUri" />
      <TextArea
        {...about(form, 'redirectUris')}
        rows={2}
        spellCheck={false}
        autoCapitalize="none"
        onChange={(event) => form.set({ redirectUris: event.target.value })}
      />
      <KeyFields form={form} tool={tool} />
      <Privacy form={form} sharesPersonData={sharesPersonData} />
      {form.problem ? (
        <Notice tone="warning" role="alert">
          {form.problem}
        </Notice>
      ) : null}
    </>
  );
}
