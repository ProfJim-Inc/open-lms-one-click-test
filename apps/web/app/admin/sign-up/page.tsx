import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { loadMe } from '../../_api/me';
import { SIGN_IN_PATH } from '../../_auth/session';
import { ENTRY_COPY } from '../_entry/copy';
import { SignUp } from '../_entry/SignUp';
import { entryBrand } from '../_entry/state-screen';
import { ADMIN_HOME } from '../_menu/menu';
import { ADMIN_TITLE } from '../_ui/brand';

export const metadata = { title: `${ENTRY_COPY.signUp} · ${ADMIN_TITLE}` };

export default async function SignUpPage(): Promise<ReactNode> {
  const { kind } = await loadMe();
  if (kind === 'ok') {
    redirect(ADMIN_HOME);
  }
  return <SignUp brand={entryBrand()} path={SIGN_IN_PATH} />;
}
