'use client';

import { Button, TextField } from '@open-lms/maker-ui';
import { usePathname } from 'next/navigation';
import { Suspense, use, type JSX, type ReactNode } from 'react';
import type { SignInProvider, SignInWays } from '../../_auth/sign-in-ways';
import { keepQuery } from '../_ui/StateActions';
import { ENTRY_COPY as C, SIGN_UP_PATH } from './copy';
import type { EntryBrand } from './BrandName';
import { ByWidth } from './ByWidth';
import { EntryPage } from './EntryPage';
import * as S from './entry-styles';
import { GoogleMark } from './GoogleMark';
import { LockMark } from './LockMark';
import type { SignInWords } from './sign-in-words';

const GOOGLE = 'google';

/** Straight to a sign-in of the company's own. It needs no email first. */
function ProviderButton({ alias, label, short }: SignInProvider & { short: boolean }): JSX.Element {
  const google = alias === GOOGLE;
  return (
    <Button
      type="submit"
      variant="secondary"
      size="lg"
      name="provider"
      value={alias}
      title={label ?? undefined}
      startIcon={google ? <GoogleMark /> : <LockMark />}
    >
      {google ? C.google : companyName(short, label ?? alias)}
    </Button>
  );
}

const companyName = (short: boolean, name: string): ReactNode =>
  short ? <ByWidth wide={C.sso} phone={C.phoneSso} /> : name;

const KEEP_LEARNING = (
  <>
    {C.phoneTitleTop} <br />
    {C.phoneTitleEnd}
  </>
);

/**
 * A form of their own, so an email typed above is not sent along. With one company sign-in,
 * "SSO" says enough. With more, each needs its own name, in full.
 */
function OtherWays({ path, returnTo, ways: asked }: OtherWaysProps): JSX.Element | null {
  const ways = use(asked);
  const providers = ways.kind === 'known' ? ways.providers : [];
  if (providers.length === 0) {
    return null;
  }
  const short = providers.filter(({ alias }) => alias !== GOOGLE).length === 1;
  return (
    <form action={path} method="get" onSubmit={keepQuery}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <S.Or>{C.or}</S.Or>
      <S.Ways data-short={short || undefined}>
        {providers.map((provider) => (
          <ProviderButton key={provider.alias} {...provider} short={short} />
        ))}
      </S.Ways>
    </form>
  );
}

export interface SignInProps {
  brand: EntryBrand;
  /** Where the form goes: the route that starts sign-in at Keycloak. */
  path: string;
  /** A learner has no setup to start, and gets the learner's words. */
  learner?: boolean;
  /** The install's own heading and line, in place of the usual ones. */
  own?: SignInWords;
  /** What this install offers. It appears when Keycloak has answered. */
  ways: Promise<SignInWays>;
}

interface WordsProps {
  ways: Promise<SignInWays>;
  usual: string;
  code: string;
}

function KnownWords({ ways: asked, usual, code }: WordsProps): string {
  const ways = use(asked);
  return ways.kind === 'known' && ways.emailCode ? code : usual;
}

/** Only the words wait for Keycloak, so nothing that was typed is lost when it answers. */
function Words(props: WordsProps): JSX.Element {
  return (
    <Suspense fallback={props.usual}>
      <KnownWords {...props} />
    </Suspense>
  );
}

interface OtherWaysProps extends Omit<SignInProps, 'brand' | 'learner' | 'own'> {
  returnTo: string;
}

const SetupInstead = (): JSX.Element => (
  <>
    <ByWidth wide={C.noAccount} phone={C.phoneNoAccount} />{' '}
    <S.FootLink href={SIGN_UP_PATH}>
      <ByWidth wide={C.signUp} phone={C.phoneSignUp} />
    </S.FootLink>
  </>
);

/**
 * The sign-in page, for a signed-out person on any address of the LMS. It comes back to that
 * address. Keycloak asks for the password or the emailed code, so neither is typed here.
 */
export function SignIn(props: SignInProps): JSX.Element {
  const { brand, path, learner = false, own = {}, ways } = props;
  const returnTo = usePathname();
  const words = {
    ...(learner && { title: KEEP_LEARNING, lead: C.learnerLead }),
    phoneTitle: own.title ?? KEEP_LEARNING,
    ...own,
  };
  return (
    <EntryPage brand={brand} label={C.signIn} {...words}>
      <form action={path} method="post" onSubmit={keepQuery}>
        <input type="hidden" name="returnTo" value={returnTo} />
        <TextField
          size="lg"
          type="email"
          name="email"
          label={<Words ways={ways} usual={C.email} code={C.codeEmail} />}
          placeholder={C.placeholder}
          autoComplete="email"
        />
        <Button type="submit" size="lg" fullWidth>
          <Words ways={ways} usual={C.next} code={C.sendCode} />
        </Button>
      </form>
      <Suspense fallback={null}>
        <OtherWays path={path} returnTo={returnTo} ways={ways} />
      </Suspense>
      <S.Foot>{learner ? C.learnerNoAccount : <SetupInstead />}</S.Foot>
    </EntryPage>
  );
}
