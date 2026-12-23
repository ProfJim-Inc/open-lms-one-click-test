import type { JSX } from 'react';
import { SETTINGS_TITLE } from '../../_ui/routes';
import type { SettingsProps } from '../types';
import { Connectors } from './Connectors';
import { McpConnections } from './McpConnections';
import styles from './settings.module.css';
import ui from './ui.module.css';

const Title = (): JSX.Element => <h1 className={ui.title}>{SETTINGS_TITLE}</h1>;

/** What a person sets for themselves: their own accounts, then the assistants they may use. */
export function Settings({ connection, ...own }: SettingsProps): JSX.Element {
  if (connection && own.connectors.length === 0) {
    return (
      <div className={`${ui.pane} ${styles.settings}`}>
        <Title />
        <McpConnections url={connection.url} providers={connection.providers} />
      </div>
    );
  }
  return (
    <div className={ui.pane}>
      <div>
        <Title />
        <p className={ui.lead}>Connect your work so practice matches your day</p>
      </div>
      <Connectors {...own} />
      {connection ? (
        <div className={styles.settings}>
          <McpConnections url={connection.url} providers={connection.providers} />
        </div>
      ) : null}
    </div>
  );
}
