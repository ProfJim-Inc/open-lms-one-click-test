'use client';

import { MAX_CATEGORY_LENGTH } from '@open-lms/contracts';
import { Button, TextField } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import * as S from './category-styles';
import { FORM_COPY as C } from './form-copy';
import { Hint } from './styles';
import { fieldId } from './useCourseForm';

interface CategoryFieldProps {
  value: string;
  error: string | undefined;
  /** The categories in use, to choose from. */
  categories: readonly string[];
  disabled: boolean;
  onChange: (value: string) => void;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What is typed is the category at once, so moving on without "Add" loses nothing. */
function useAdding({ value, categories, onChange }: CategoryFieldProps) {
  const [before, setBefore] = useState<string | null>(null);
  const group = useRef<HTMLFieldSetElement>(null);
  const adding = before !== null;
  const wasAdding = useRef(false);
  useEffect(() => {
    if (wasAdding.current && !adding) {
      group.current?.querySelector<HTMLElement>('[aria-pressed="true"], [data-new]')?.focus();
    }
    wasAdding.current = adding;
  }, [adding]);
  return {
    group,
    adding,
    start: () => {
      setBefore(value);
      onChange('');
    },
    /** One that is in use already keeps its spelling. */
    settle: () => onChange(categories.find((name) => same(name, value)) ?? value.trim()),
    close: () => setBefore(null),
    cancel: () => {
      onChange(before ?? '');
      setBefore(null);
    },
  };
}

type Adding = ReturnType<typeof useAdding>;

/** The new category's name, with focus in it from the start. */
function NewCategory({ field, adding }: { field: CategoryFieldProps; adding: Adding }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector('input')?.focus(), []);
  const add = () => {
    adding.settle();
    adding.close();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      // Adds the category, and does not send the form it is in.
      event.preventDefault();
      add();
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      adding.cancel();
    }
  };
  return (
    <S.NewRow ref={box} onKeyDown={onKeyDown}>
      <TextField
        id={fieldId('category')}
        label={C.newCategoryName}
        maxLength={MAX_CATEGORY_LENGTH}
        autoComplete="off"
        value={field.value}
        error={field.error}
        disabled={field.disabled}
        onBlur={adding.settle}
        onChange={(event) => field.onChange(event.target.value)}
      />
      <Button variant="secondary" disabled={field.disabled} onClick={add}>
        {C.addCategory}
      </Button>
    </S.NewRow>
  );
}

/** The categories in use, and the course's own when it is a new one. */
const namesOf = ({ value, categories }: CategoryFieldProps): readonly string[] =>
  value.trim() === '' || categories.some((name) => same(name, value))
    ? categories
    : [...categories, value.trim()];

function Chips({ field, onNew }: { field: CategoryFieldProps; onNew: () => void }): JSX.Element {
  const { value, disabled, onChange } = field;
  return (
    <S.Chips>
      {namesOf(field).map((name) => (
        <S.Chip
          key={name}
          type="button"
          aria-pressed={same(name, value)}
          disabled={disabled}
          // Pressing the chosen one again takes it off: a course needs no category.
          onClick={() => onChange(same(name, value) ? '' : name)}
        >
          {name}
        </S.Chip>
      ))}
      <S.NewChip type="button" data-new="" disabled={disabled} onClick={onNew}>
        {C.newCategory}
      </S.NewChip>
    </S.Chips>
  );
}

/** What the course is filed under: one of the categories in use, or a new one. */
export function CategoryField(props: CategoryFieldProps): JSX.Element {
  const adding = useAdding(props);
  return (
    <S.Group ref={adding.group} aria-describedby="category-hint">
      <S.Name>{C.category}</S.Name>
      {adding.adding ? (
        <NewCategory field={props} adding={adding} />
      ) : (
        <Chips field={props} onNew={adding.start} />
      )}
      {props.error && !adding.adding ? (
        <S.Problem id={fieldId('category')} tabIndex={-1}>
          {props.error}
        </S.Problem>
      ) : null}
      <Hint id="category-hint">{C.categoryHint}</Hint>
    </S.Group>
  );
}
