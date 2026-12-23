'use client';

import { PEOPLE_LIMITS } from '@open-lms/contracts';
import { Notice, TextField } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { findHref, type useAddForm, type Inputs } from './useAddForm';

export const ADD_TITLE = 'Add a person';
export const NO_INVITE =
  'No invite is sent here: you can send one from their row in the list afterwards. They sign in with this email address, and their account is matched to it the first time they sign in.';

export interface AddFieldsProps {
  form: ReturnType<typeof useAddForm>;
  inputs: Inputs;
}

/** The name and email of a new person, with what is wrong next to each. */
export function AddFields({ form, inputs }: AddFieldsProps): JSX.Element {
  const { state } = form;
  return (
    <>
      <TextField
        ref={inputs.displayName}
        label="Name"
        value={form.name}
        maxLength={PEOPLE_LIMITS.displayName}
        autoComplete="off"
        error={state.errors.displayName}
        onChange={(event) => form.setName(event.target.value)}
      />
      <TextField
        ref={inputs.email}
        label="Email"
        type="email"
        value={form.email}
        maxLength={PEOPLE_LIMITS.email}
        autoComplete="off"
        error={state.errors.email}
        onChange={(event) => form.setEmail(event.target.value)}
      />
      {state.taken ? (
        <ActionLink href={findHref(state.taken)}>Find the person with this email</ActionLink>
      ) : null}
    </>
  );
}

/** A problem that is not about one field, announced at once. */
export function AddProblem({ form }: Pick<AddFieldsProps, 'form'>): JSX.Element | null {
  return form.state.problem ? (
    <Notice tone="warning" role="alert">
      {form.state.problem}
    </Notice>
  ) : null;
}
