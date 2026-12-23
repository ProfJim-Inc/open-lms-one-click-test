import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { loadBrand } from '../_api/brand';
import { OrganizationIcon } from '../_brand/TabIcon';
import { SIGN_IN_PATH, SIGN_OUT_PATH } from '../_auth/session';
import { signInPage } from '../admin/_entry/state-screen';
import { nameOf } from '../admin/_guard/shell-data';
import { offersAdminArea } from '../admin/_guard/two-step';
import { loadAccount } from './_guard/account';
import { decideLearner } from './_guard/decide';
import { loadLearner } from './_guard/who';
import { brandOf } from './_home/brand';
import { loadCoach } from './_home/coach';
import { currentTheme } from './_themes';
import { LearnerStateScreen } from './_ui/LearnerMessage';

/** Asks for the picture behind the page before the style sheet does. */
function loadEarly(picture: string | null): void {
  if (picture !== null) {
    preload(picture, { as: 'image', fetchPriority: 'high' });
  }
}

/** The brand. Its picture is asked for as soon as it is known, and doesn't wait for who is here. */
async function brandWithPicture(picture: string | null) {
  const brand = await loadBrand();
  loadEarly(brand.background ?? picture);
  return brand;
}

/** The theme's frame, and the page or why it cannot be shown. Each page checks again for itself. */
export default async function LearnerLayout({ children }: { children: ReactNode }) {
  const { Shell, picture } = currentTheme();
  const [who, account, { look, logo, background }, coach] = await Promise.all([
    loadLearner(),
    loadAccount(),
    brandWithPicture(picture),
    loadCoach(),
  ]);
  const decision = decideLearner(who);
  if (decision.kind === 'state' && decision.state.kind === 'signed_out') {
    return signInPage(true);
  }
  const frame = { account, brand: brandOf(), signOutPath: SIGN_OUT_PATH };
  if (decision.kind === 'state') {
    return (
      <Shell person={null} look={null} background={null} {...frame}>
        <LearnerStateScreen
          kind={decision.state.kind}
          requestId={decision.state.requestId}
          signInPath={SIGN_IN_PATH}
          signOutPath={SIGN_OUT_PATH}
        />
      </Shell>
    );
  }
  const { me } = decision;
  return (
    <Shell
      {...frame}
      person={{ name: nameOf(me), hasAdminAccess: offersAdminArea(me) }}
      brand={{ ...frame.brand, picture: logo ?? frame.brand.picture }}
      look={look}
      background={background}
      coach={coach}
    >
      <OrganizationIcon logo={logo} />
      {children}
    </Shell>
  );
}
