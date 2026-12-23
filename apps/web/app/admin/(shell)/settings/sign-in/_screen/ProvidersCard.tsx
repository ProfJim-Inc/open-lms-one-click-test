'use client';

import { SectionCard } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { SignInProvider, SignInWays } from '../../../../../_auth/sign-in-ways';
import { VisuallyHidden } from '../../../../_ui/parts';
import * as C from '../_copy/providers';
import * as S from './styles';

function ProviderItem({ alias, label }: SignInProvider): JSX.Element {
  return (
    <S.Row>
      <S.Name>{label ?? alias}</S.Name>
      <S.Value>{label === null ? C.STRAIGHT : C.shortName(alias)}</S.Value>
    </S.Row>
  );
}

/**
 * The ways to sign in that are switched on, to read only: they are changed in Keycloak, and the
 * LMS has no rights there.
 */
export function ProvidersCard({ ways }: { ways: SignInWays }): JSX.Element {
  return (
    <SectionCard title={C.TITLE} description={C.LEAD}>
      <S.Stack>
        {ways.kind === 'known' ? (
          <S.Rows aria-label={C.LIST_LABEL}>
            {ways.emailCode ? (
              <S.Row>
                <S.Name>{C.EMAIL_CODE}</S.Name>
                <S.Value>{C.EMAIL_CODE_NOTE}</S.Value>
              </S.Row>
            ) : null}
            {ways.password ? (
              <S.Row>
                <S.Name>{C.PASSWORD}</S.Name>
                <S.Value>{C.PASSWORD_NOTE}</S.Value>
              </S.Row>
            ) : null}
            {ways.providers.map((provider) => (
              <ProviderItem key={provider.alias} {...provider} />
            ))}
          </S.Rows>
        ) : null}
        <S.Prose>
          {ways.kind === 'unknown' ? <p>{C.UNKNOWN}</p> : null}
          <p>{C.WHERE}</p>
          <p>
            <a href={C.GUIDE_URL} target="_blank" rel="noopener noreferrer">
              {C.GUIDE}
              <VisuallyHidden> {C.NEW_TAB}</VisuallyHidden>
            </a>
          </p>
        </S.Prose>
      </S.Stack>
    </SectionCard>
  );
}
