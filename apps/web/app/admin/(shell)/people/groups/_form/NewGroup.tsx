'use client';

import { Breadcrumbs, Button, PageHeader, SectionCard } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ActionLink, PageStack, ShellLink } from '../../../../_ui/parts';
import * as S from '../../_person/styles';
import { GROUPS_PATH } from '../_list/list-state';
import { NEW_GROUP } from '../_copy/groups';
import { GroupFields } from './GroupFields';
import { useNewGroup } from './useNewGroup';

/** The new group page: a name and a description. People are added on the group itself. */
export function NewGroup(): JSX.Element {
  const { form, sending } = useNewGroup();
  const trail = [{ label: 'Groups', href: GROUPS_PATH }, { label: NEW_GROUP.title }];
  return (
    <PageStack>
      <PageHeader
        title={NEW_GROUP.title}
        breadcrumbs={<Breadcrumbs linkComponent={ShellLink} items={trail} />}
      />
      <SectionCard title="Details" description={NEW_GROUP.lead}>
        <S.Form onSubmit={form.submit} noValidate aria-label={NEW_GROUP.title}>
          <GroupFields form={form} />
          <S.Buttons>
            <Button type="submit" loading={sending} busyLabel={NEW_GROUP.making}>
              {NEW_GROUP.make}
            </Button>
            <ActionLink href={GROUPS_PATH}>Cancel</ActionLink>
          </S.Buttons>
        </S.Form>
      </SectionCard>
    </PageStack>
  );
}
