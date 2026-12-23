import type { Permission, Setup, SetupChoices } from '@open-lms/contracts';
import type { RefObject } from 'react';
import { ADD_PATH } from '../(shell)/courses/_list/list-state';
import { IMPORT_CSV } from '../(shell)/people/_copy/import';
import { IMPORT_PATH, PEOPLE_PATH } from '../(shell)/people/_list/list-state';
import { ADMIN_HOME, entryByKey } from '../_menu/menu';
import { ActionLink } from '../_ui/parts';
import { CHOICES, COPY as C } from './copy';
import * as S from './setup-styles';
import { addressOf, goTo } from './steps';

interface Props {
  heading: RefObject<HTMLHeadingElement | null>;
  saved: Setup;
  permissions: Permission[];
}

function PeopleStep({
  choice,
  permissions,
}: {
  choice: SetupChoices['people'];
  permissions: Permission[];
}) {
  const canRead = permissions.includes('people.read');
  const canManage = canRead && permissions.includes('people.manage');
  let link = canRead ? <ActionLink href={PEOPLE_PATH}>{C.reviewPeople}</ActionLink> : null;
  if (canManage && choice === 'csv') {
    link = <ActionLink href={IMPORT_PATH}>{IMPORT_CSV}</ActionLink>;
  } else if (canManage && choice === 'first-sign-in') {
    link = <ActionLink href={`${PEOPLE_PATH}/new`}>{C.addPerson}</ActionLink>;
  }
  return (
    <li>
      {choice === 'csv' && !canManage
        ? C.askToImport
        : CHOICES.people.find((option) => option.id === choice)?.next}
      {link}
    </li>
  );
}

/** Some setup work still happens in Keycloak or a directory, outside the admin area. */
function NextSteps({ choices, permissions }: NextStepsProps) {
  const signIn = entryByKey('sign-in');
  return (
    <S.Tasks>
      <li>
        {CHOICES.signIn.find((option) => option.id === choices.signIn)?.next}
        {!signIn.permission || permissions.includes(signIn.permission) ? (
          <ActionLink href={signIn.path}>{C.openSignIn}</ActionLink>
        ) : null}
      </li>
      <PeopleStep choice={choices.people} permissions={permissions} />
      <li>
        {CHOICES.content.find((option) => option.id === choices.content)?.next}
        {permissions.includes('courses.manage') ? (
          <ActionLink href={ADD_PATH}>
            {choices.content === 'bring' ? C.linkCourse : C.newCourse}
          </ActionLink>
        ) : null}
      </li>
    </S.Tasks>
  );
}

interface NextStepsProps {
  choices: SetupChoices;
  permissions: Permission[];
}

export function Ready({ heading, saved, permissions }: Props) {
  const { name, choices } = saved;
  if (!choices) {
    return null;
  }
  return (
    <S.Ready>
      <S.Title ref={heading} tabIndex={-1}>
        {C.ready(name)}
      </S.Title>
      <S.Lead>{C.nextSteps}</S.Lead>
      <NextSteps choices={choices} permissions={permissions} />
      <S.Home href={ADMIN_HOME}>{C.home}</S.Home>
      <ActionLink
        href={addressOf('content')}
        onNavigate={(event) => {
          event.preventDefault();
          goTo('content');
        }}
      >
        {C.edit}
      </ActionLink>
    </S.Ready>
  );
}
