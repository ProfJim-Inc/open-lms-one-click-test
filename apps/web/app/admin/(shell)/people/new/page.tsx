import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { PageRefused } from '../../../_ui/pages';
import { AddPerson } from '../_add/AddPerson';

export const generateMetadata = adminTitle('people');

// The menu entry asks for "see people"; adding needs more, so this page checks that itself.
export default adminPage('people', ({ me }) =>
  me.permissions.includes('people.manage') ? <AddPerson /> : <PageRefused label="Adding people" />,
);
