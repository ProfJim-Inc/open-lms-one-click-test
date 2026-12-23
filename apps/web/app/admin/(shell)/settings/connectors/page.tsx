import { fetchConnectorApps } from '../../../../_api/connector-apps';
import { adminPage, adminTitle } from '../../../_guard/admin-page';
import { problemOf } from '../../../_list/problem';
import { ConnectorsScreen, type ConnectorsView } from './_screen/ConnectorsScreen';
import { sourceOf } from './_screen/sources';

export const generateMetadata = adminTitle('connectors');

/** The API answers "not found" while this install has connectors turned off. */
async function loadView(): Promise<ConnectorsView> {
  const apps = await fetchConnectorApps();
  if (apps.ok) {
    return { kind: 'ready', sources: apps.data.items.map(sourceOf) };
  }
  return apps.kind === 'not_found'
    ? { kind: 'off' }
    : { kind: 'problem', problem: problemOf(apps) };
}

export default adminPage('connectors', async ({ entry }) => (
  <ConnectorsScreen entry={entry} view={await loadView()} />
));
