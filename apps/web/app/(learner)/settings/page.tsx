import { readMcpConnection } from '../../_api/mcp-connection';
import { learnerFailure, learnerPage, learnerTitle } from '../_guard/learner-page';
import { usesSample } from '../_home/uses-sample';
import { loadConnectors } from '../_learning/load';
import { currentTheme } from '../_themes';
import { RememberEmpty } from '../_themes/known-empty';
import type { SettingsProps } from '../_themes/types';
import { SETTINGS_TITLE } from '../_ui/routes';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const generateMetadata = learnerTitle<Props>(SETTINGS_TITLE);

const NO_ASSISTANTS = { ok: true, data: { enabled: false } } as const;

export default learnerPage<Props>(async (_context, { searchParams }) => {
  const [own, assistants] = await Promise.all([
    loadConnectors(),
    usesSample() ? NO_ASSISTANTS : readMcpConnection(),
  ]);
  if (!own.ok) {
    return learnerFailure(own.failure);
  }
  if (!assistants.ok) {
    return learnerFailure(assistants.failure);
  }
  const { Settings } = currentTheme();
  const { connected: provider } = await searchParams;
  // Anyone can write the address, so it is believed only when the account really is connected.
  const fresh = own.data.find(({ id, connected }) => connected && id === provider);
  const props: SettingsProps = { connectors: own.data, justConnected: fresh?.name };
  const { enabled } = assistants.data;
  return (
    <>
      {enabled ? <Settings {...props} connection={assistants.data} /> : <Settings {...props} />}
      <RememberEmpty screen="settings" isEmpty={!enabled && own.data.length === 0} />
    </>
  );
});
