'use client';

import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, MAX_URL_LENGTH } from '@open-lms/contracts';
import { Notice, RadioGroup, TextArea, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { CategoryField } from './CategoryField';
import { isKeepingFile, type FieldErrors, type FormRules, type FormValues } from './course-form';
import { FORM_COPY as C } from './form-copy';
import * as S from './styles';
import { fieldId } from './useCourseForm';

export interface FieldsProps {
  values: FormValues;
  errors: FieldErrors;
  set: (change: Partial<FormValues>) => void;
  /** While the form is being sent. */
  disabled: boolean;
  rules?: FormRules;
  /** The categories in use, to choose from. */
  categories?: readonly string[];
}

const KINDS = [
  { value: 'link', label: C.link },
  { value: 'video', label: C.video },
] as const;
const RULES = [
  { value: 'on_confirm', label: C.onConfirm },
  { value: 'on_open', label: C.onOpen },
] as const;

function LengthFields({ values, errors, set, disabled }: FieldsProps): JSX.Element {
  return (
    <S.Length aria-describedby="course-length-hint">
      <S.Legend>{C.length}</S.Legend>
      <S.Pair>
        <TextField
          id={fieldId('length')}
          label={C.minutes}
          inputMode="numeric"
          value={values.minutes}
          error={errors.length}
          disabled={disabled}
          onChange={(event) => set({ minutes: event.target.value })}
        />
        <TextField
          label={C.seconds}
          inputMode="numeric"
          value={values.seconds}
          aria-invalid={errors.length ? true : undefined}
          disabled={disabled}
          onChange={(event) => set({ seconds: event.target.value })}
        />
      </S.Pair>
      <S.Hint id="course-length-hint">{C.lengthHint}</S.Hint>
    </S.Length>
  );
}

function VideoFields(props: FieldsProps): JSX.Element {
  const { values, errors, set, disabled, rules = {} } = props;
  return (
    <>
      {isKeepingFile(values, rules) ? null : <LengthFields {...props} />}
      <TextField
        id={fieldId('percent')}
        label={C.percent}
        hint={C.percentHint}
        inputMode="numeric"
        value={values.percent}
        error={errors.percent}
        disabled={disabled}
        onChange={(event) => set({ percent: event.target.value })}
      />
    </>
  );
}

/** The address, with what to put there. */
export function UrlField({ values, errors, set, disabled, rules }: FieldsProps): JSX.Element {
  const videoHint = rules?.keepsFile ? C.fileHint : C.videoHint;
  return (
    <>
      <TextField
        id={fieldId('url')}
        label={C.url}
        hint={values.kind === 'video' ? videoHint : C.linkHint}
        type="url"
        inputMode="url"
        maxLength={MAX_URL_LENGTH}
        value={values.url}
        error={errors.url}
        disabled={disabled}
        onChange={(event) => set({ url: event.target.value })}
      />
      {values.kind === 'video' && values.url.trim().toLowerCase().startsWith('http://') ? (
        <Notice tone="warning">{C.mixed}</Notice>
      ) : null}
    </>
  );
}

/** When it is done: how much of a video, or what a page asks for. */
export function DoneFields(props: FieldsProps): JSX.Element {
  const { values, set, disabled } = props;
  return values.kind === 'video' ? (
    <VideoFields {...props} />
  ) : (
    <RadioGroup
      label={C.rule}
      options={RULES}
      value={values.completionRule}
      disabled={disabled}
      onChange={(rule) => set({ completionRule: rule === 'on_open' ? 'on_open' : 'on_confirm' })}
    />
  );
}

/** What the course opens: its type, its address and when it is done. */
export function ContentFields(props: FieldsProps): JSX.Element {
  const { values, set, disabled } = props;
  return (
    <>
      <RadioGroup
        label={C.kind}
        options={KINDS}
        value={values.kind}
        disabled={disabled}
        onChange={(kind) => set({ kind: kind === 'video' ? 'video' : 'link' })}
      />
      <UrlField {...props} />
      <DoneFields {...props} />
    </>
  );
}

/** The course's name, what it is about and what it is filed under. */
export function DetailFields(props: FieldsProps): JSX.Element {
  const { values, errors, set, disabled, categories = [] } = props;
  return (
    <>
      <TextField
        id={fieldId('title')}
        label={C.title}
        required
        maxLength={MAX_TITLE_LENGTH}
        showCounter
        value={values.title}
        error={errors.title}
        disabled={disabled}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextArea
        id={fieldId('description')}
        label={C.description}
        hint={C.descriptionHint}
        maxLength={MAX_DESCRIPTION_LENGTH}
        rows={3}
        value={values.description}
        error={errors.description}
        disabled={disabled}
        onChange={(event) => set({ description: event.target.value })}
      />
      <CategoryField
        value={values.category}
        error={errors.category}
        categories={categories}
        disabled={disabled}
        onChange={(category) => set({ category })}
      />
    </>
  );
}

/** Every field of a course, as the page that changes one shows them. */
export function CourseFields(props: FieldsProps & { rules: FormRules }): JSX.Element {
  const { rules, ...fields } = props;
  return (
    <>
      <DetailFields {...fields} />
      {rules.contentFixed ? null : <ContentFields {...fields} rules={rules} />}
    </>
  );
}
