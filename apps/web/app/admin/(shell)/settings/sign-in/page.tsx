import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { SignInScreen } from './_screen/SignInScreen';
import { loadSignIn } from './_state/load';

export const generateMetadata = adminTitle('sign-in');

export default adminPage('sign-in', async ({ me, entry }) => (
  <SignInScreen title={entry.label} view={await loadSignIn(me.permissions)} />
));
