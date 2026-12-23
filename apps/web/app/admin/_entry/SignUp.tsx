'use client';

import { Button } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ADMIN_HOME } from '../_menu/menu';
import { ENTRY_COPY as C, SETUP_PATH } from './copy';
import type { EntryBrand } from './BrandName';
import { EntryPage } from './EntryPage';
import * as S from './entry-styles';

export interface SignUpProps {
  brand: EntryBrand;
  path: string;
}

/**
 * Accounts are given out here, never made by whoever finds the address. So this page leads the
 * first admin to setup, and tells everyone else whom to ask.
 */
export function SignUp({ brand, path }: SignUpProps): JSX.Element {
  return (
    <EntryPage brand={brand} label={C.signUp}>
      <h2>{C.signUpTitle}</h2>
      <p>{C.signUpBody}</p>
      <form action={path} method="get">
        <input type="hidden" name="returnTo" value={SETUP_PATH} />
        <Button type="submit" size="lg" fullWidth>
          {C.startSetup}
        </Button>
      </form>
      <p>{C.invited}</p>
      <S.Foot>
        {C.haveAccount} <S.FootLink href={ADMIN_HOME}>{C.signIn}</S.FootLink>
      </S.Foot>
    </EntryPage>
  );
}
