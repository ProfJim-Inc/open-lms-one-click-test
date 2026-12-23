import { McpSettings } from '@open-lms/contracts';
import { callAdminApi } from '../../../../_api/admin-call';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { problemOf } from '../../../_list/problem';
import { Screen } from './Screen';

export const generateMetadata = adminTitle('mcp');
export default adminPage('mcp', async ({ entry }) => {
  const result = await callAdminApi({ path: '/admin/mcp', shape: McpSettings });
  return (
    <Screen
      entry={entry}
      view={result.ok ? { settings: result.data } : { problem: problemOf(result) }}
    />
  );
});
