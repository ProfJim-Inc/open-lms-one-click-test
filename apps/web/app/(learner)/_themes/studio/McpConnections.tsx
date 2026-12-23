'use client';

import { useCopy } from '@open-lms/maker-ui';
import { useId, useRef, useState, type JSX } from 'react';
import {
  ASSISTANTS,
  COPY_STEP,
  SECRET_NOTE,
  SIGN_IN_STEP,
  type Assistant,
} from './assistants.data';
import styles from './mcp-connections.module.css';
import ui from './ui.module.css';

interface Props {
  url: string;
  providers: readonly Assistant[];
}

/** Copies the URL. Where the browser refuses every way to copy, selects it for the person instead. */
function useCopyAddress() {
  const address = useRef<HTMLSpanElement>(null);
  const [refused, setRefused] = useState(false);
  const { copied, copy } = useCopy({
    onCopied: () => setRefused(false),
    onError: () => {
      if (address.current) {
        window.getSelection()?.selectAllChildren(address.current);
      }
      setRefused(true);
    },
  });
  return { address, copied, copy, refused };
}

function CopyButton({ copied, onPress }: { copied: boolean; onPress: () => void }): JSX.Element {
  const label = copied ? 'Copied' : 'Copy';
  return (
    <button type="button" className={ui.button} data-solid="" onClick={onPress}>
      <svg
        key={label}
        className={styles.swap}
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 18 18"
      >
        {copied ? (
          <path d="M3 9.5 7 13.5 15 5" />
        ) : (
          <>
            <rect x="6" y="6" width="10" height="10" rx="2" />
            <path d="M3 12H2V2H12V3" />
          </>
        )}
      </svg>
      <span aria-live="polite">
        <span key={label} className={styles.swap}>
          {label}
        </span>
      </span>
    </button>
  );
}

function ConnectionAddress({ url }: { url: string }): JSX.Element {
  const { address, copied, copy, refused } = useCopyAddress();
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <span className={styles.label} id={id}>
        Connection URL
      </span>
      <div className={styles.address}>
        <span className={styles.url} ref={address} dir="ltr">
          {url}
        </span>
        <CopyButton copied={copied} onPress={() => void copy(url)} />
      </div>
      <p className={styles.notice} role="status">
        {refused && 'Select the URL and copy it manually.'}
      </p>
    </div>
  );
}

function Guide({ providers }: Pick<Props, 'providers'>): JSX.Element | null {
  const [choice, select] = useState<Assistant>('claude');
  const current = providers.includes(choice) ? choice : providers[0];
  if (!current) {
    return null;
  }
  const { find, wayOut, clientId } = ASSISTANTS[current];

  return (
    <div>
      <div className={styles.guide}>
        <h3>How to connect</h3>
        {providers.length > 1 && (
          <div className={ui.pills} role="group" aria-label="Setup guide">
            {providers.map((id) => (
              <button
                key={id}
                type="button"
                className={ui.pill}
                aria-pressed={id === current}
                onClick={() => select(id)}
              >
                {ASSISTANTS[id].name}
              </button>
            ))}
          </div>
        )}
      </div>
      <ol>
        <li>{COPY_STEP}</li>
        <li aria-live="polite">{find}</li>
        <li>{SIGN_IN_STEP}</li>
      </ol>
      <p className={styles.wayOut} aria-live="polite">
        {wayOut} <code className={styles.clientId}>{clientId}</code>. {SECRET_NOTE}
      </p>
    </div>
  );
}

export function McpConnections({ providers, url }: Props): JSX.Element | null {
  if (providers.length === 0) {
    return null;
  }

  return (
    <section className={styles.panel} aria-label="MCP connections">
      <div>
        <h2>
          <span>MCP connections</span>
        </h2>
        <p className={ui.lead}>
          Ask {providers.map((id) => ASSISTANTS[id].name).join(' or ')} about your courses and
          progress.
        </p>
      </div>
      <ConnectionAddress key={url} url={url} />
      <Guide providers={providers} />
      <p className={styles.privacy}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
          <rect x="3" y="8" width="12" height="9" rx="2" />
          <path d="M5 8V5a4 4 0 0 1 8 0v3M9 12v1" />
        </svg>
        Access is read-only and limited to your own learning data.
      </p>
    </section>
  );
}
