'use client';

import { ConfirmDialog } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { CONNECTED } from '../../_connections/connection-copy';
import { useConnections, type Connections } from '../../_connections/use-connections';
import type { Connector } from '../../_learning/model';
import type { SettingsProps } from '../types';
import styles from './settings.module.css';
import ui from './ui.module.css';

interface ConnectorRowProps {
  connector: Connector;
  connections: Connections;
  onLeave: () => void;
}

/** Only the name, and what needs the person. The rest is a press away, so the list stays short. */
function About({ connector }: { connector: Connector }): JSX.Element {
  const { name, text, logo, state, detail } = connector;
  const [open, setOpen] = useState(false);
  return (
    <>
      <span className={styles.logo} aria-hidden="true">
        {logo === null ? name.charAt(0) : <img src={logo} alt="" />}
      </span>
      <span className={ui.text}>
        <button
          type="button"
          className={styles.more}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <b>{name}</b>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        {state !== null && (open || state !== CONNECTED) ? <span>{state}</span> : null}
        {open ? <span>{text}</span> : null}
        {open && detail !== null ? <span>{detail}</span> : null}
      </span>
    </>
  );
}

function ConnectorRow({ connector, connections, onLeave }: ConnectorRowProps): JSX.Element {
  const { id, name, connected, reconnect } = connector;
  const { busy, connect } = connections;
  // The button stays usable to the keyboard while it waits, so focus is not lost.
  const press = (run: () => void) => () => (busy === null ? run() : undefined);
  const open = press(() => void connect(connector));
  const action = connected ? 'Disconnect' : 'Connect';
  return (
    <li className={ui.row}>
      <About connector={connector} />
      <span className={styles.actions}>
        {reconnect ? (
          <button
            type="button"
            className={`${ui.button} ${styles.action}`}
            aria-label={`Connect again to ${name}`}
            aria-disabled={busy !== null}
            onClick={open}
          >
            Connect again
          </button>
        ) : null}
        {/* One button that changes its words, so focus stays on it after disconnecting. */}
        <button
          key="toggle"
          type="button"
          className={`${ui.button} ${connected ? styles.quiet : ''} ${styles.action}`}
          aria-label={`${action} ${name}`}
          aria-busy={busy === id}
          aria-disabled={busy !== null}
          onClick={connected ? press(onLeave) : open}
        >
          {action}
        </button>
      </span>
    </li>
  );
}

/** What the last press came to. Both stay on the page, so a screen reader hears the first one. */
function News({ connections, news }: { connections: Connections; news: string | null }) {
  const { failure, done, busy } = connections;
  return (
    <>
      <p role="status" className={styles.note}>
        {done ?? (failure === null && busy === null ? news : null)}
      </p>
      <p role="alert" className={styles.note}>
        {failure}
      </p>
    </>
  );
}

interface LeaveQuestionProps {
  /** Null while nothing is asked. */
  connector: Connector | null;
  busy: boolean;
  onLeave: (connector: Connector) => void;
  onClose: () => void;
}

function LeaveQuestion({ connector, busy, onLeave, onClose }: LeaveQuestionProps): JSX.Element {
  return (
    <ConfirmDialog
      open={connector !== null}
      tone="danger"
      title={`Disconnect ${connector?.name ?? ''}?`}
      message="The names and links read from it are deleted here. Nothing changes in the account itself."
      confirmLabel="Disconnect"
      loading={busy}
      onConfirm={() => (connector === null ? undefined : onLeave(connector))}
      onClose={onClose}
    />
  );
}

type ConnectorsProps = Pick<SettingsProps, 'connectors' | 'justConnected'>;

/** The person's own accounts: connect one, see how it is doing, disconnect it. */
export function Connectors({ connectors, justConnected }: ConnectorsProps): JSX.Element {
  const connections = useConnections(connectors);
  const [leaving, setLeaving] = useState<Connector | null>(null);
  const leave = async (connector: Connector): Promise<void> => {
    await connections.remove(connector);
    setLeaving(null);
  };
  return (
    <>
      <News
        connections={connections}
        news={justConnected === undefined ? null : `${justConnected} is connected.`}
      />
      {connectors.length === 0 ? (
        <p className={ui.empty}>Your admin has not turned on any connectors yet.</p>
      ) : (
        <ul className={`${ui.rows} ${styles.pairs}`} aria-label="Connectors">
          {connections.items.map((connector) => (
            <ConnectorRow
              key={connector.id}
              connector={connector}
              connections={connections}
              onLeave={() => setLeaving(connector)}
            />
          ))}
        </ul>
      )}
      <LeaveQuestion
        connector={leaving}
        busy={connections.busy !== null}
        onLeave={(connector) => void leave(connector)}
        onClose={() => setLeaving(null)}
      />
    </>
  );
}
