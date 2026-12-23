import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { ToolsScreen } from './_screen/ToolsScreen';
import { loadTools } from './_state/load';

export const generateMetadata = adminTitle('outside-tools');

export default adminPage('outside-tools', async ({ me, entry }) => (
  <ToolsScreen
    entry={entry}
    view={await loadTools()}
    canMakeCourse={me.permissions.includes('courses.manage')}
  />
));
