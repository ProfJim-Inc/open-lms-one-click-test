import { adminPage, adminTitle } from '../../../../_guard/admin-page';
import { PageRefused } from '../../../../_ui/pages';
import { NewGroup } from '../_form/NewGroup';

export const generateMetadata = adminTitle('people');

// The menu entry asks for "see people"; making a group needs more, so this page checks that.
export default adminPage('people', ({ me }) =>
  me.permissions.includes('people.manage') ? <NewGroup /> : <PageRefused label="Making groups" />,
);
