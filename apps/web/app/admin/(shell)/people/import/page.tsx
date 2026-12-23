import type { Me } from '../../../../_api/me';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { PageRefused } from '../../../_ui/pages';
import { IMPORT_TITLE } from '../_copy/import';
import { ImportScreen } from '../_import/ImportScreen';

// The menu entry asks for "see people"; importing needs more, so this page checks that itself.
const mayImport = (me: Me): boolean => me.permissions.includes('people.manage');

export const generateMetadata = adminTitle('people', { name: IMPORT_TITLE, mayOpen: mayImport });

export default adminPage('people', ({ me }) =>
  mayImport(me) ? <ImportScreen /> : <PageRefused label="Importing people" />,
);
