'use client';

import { Breadcrumbs, Button, Notice, PageHeader, SectionCard } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { ActionLink, PageStack, ShellLink } from '../../../_ui/parts';
import { PEOPLE_TITLE } from '../_copy/people';
import { PEOPLE_PATH } from '../_list/list-state';
import * as S from '../_person/styles';
import { ADD_TITLE, AddFields, AddProblem, NO_INVITE } from './AddFields';
import { useAddForm, type Inputs } from './useAddForm';

/** The add page: a name and an email, checked here with the same rules the API uses. */
export function AddPerson(): JSX.Element {
  const inputs: Inputs = { displayName: useRef(null), email: useRef(null) };
  const form = useAddForm(inputs);
  useEffect(() => inputs.displayName.current?.focus(), [inputs.displayName]);
  const trail = [{ label: PEOPLE_TITLE, href: PEOPLE_PATH }, { label: ADD_TITLE }];
  return (
    <PageStack>
      <PageHeader
        title={ADD_TITLE}
        breadcrumbs={<Breadcrumbs linkComponent={ShellLink} items={trail} />}
      />
      <SectionCard title="Who to add">
        <S.Form onSubmit={form.submit} noValidate aria-label={ADD_TITLE}>
          <AddFields form={form} inputs={inputs} />
          <Notice tone="neutral">{NO_INVITE}</Notice>
          <AddProblem form={form} />
          <S.Buttons>
            <Button type="submit" loading={form.sending} busyLabel="Adding">
              Add person
            </Button>
            <ActionLink href={PEOPLE_PATH}>Cancel</ActionLink>
          </S.Buttons>
        </S.Form>
      </SectionCard>
    </PageStack>
  );
}
