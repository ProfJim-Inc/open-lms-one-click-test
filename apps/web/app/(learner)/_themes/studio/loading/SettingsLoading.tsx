import type { JSX } from 'react';
import { ASSISTANTS, COPY_STEP, SECRET_NOTE, SIGN_IN_STEP } from '../assistants.data';
import mcp from '../mcp-connections.module.css';
import styles from '../settings.module.css';
import ui from '../ui.module.css';
import shapes from './loading.module.css';
import { Line, Shape } from './pieces';

/** The page's own words, unseen: they wrap as they will once it is there. */
const LEAD = 'Ask ChatGPT about your courses and progress.';
const { find, wayOut, clientId } = ASSISTANTS.chatgpt;
const STEPS = [COPY_STEP, find, SIGN_IN_STEP] as const;

function AddressShape(): JSX.Element {
  return (
    <div>
      <span className={mcp.label}>
        <Line width="110px" />
      </span>
      <div className={mcp.address}>
        <span className={mcp.url}>
          <Line width="60%" />
        </span>
        <Shape className={ui.button}>Copy</Shape>
      </div>
    </div>
  );
}

export function SettingsLoading(): JSX.Element {
  return (
    <div className={`${ui.pane} ${styles.settings}`}>
      <h1 className={ui.title}>
        <Line width="110px" />
      </h1>
      <div className={mcp.panel}>
        <div>
          <h2>
            <Shape isText>MCP connections</Shape>
          </h2>
          <p className={ui.lead}>
            <Shape isText>{LEAD}</Shape>
          </p>
        </div>
        <AddressShape />
        <div>
          <h3>
            <Line width="130px" />
          </h3>
          <ol>
            {STEPS.map((step) => (
              <li key={step}>
                <Shape isText>{step}</Shape>
              </li>
            ))}
          </ol>
          <p className={mcp.wayOut}>
            <Shape isText>{`${wayOut} ${clientId}. ${SECRET_NOTE}`}</Shape>
          </p>
        </div>
        <p className={mcp.privacy}>
          <Shape className={shapes.icon} />
          <Shape isText>Access is read-only and limited to your own learning data.</Shape>
        </p>
      </div>
    </div>
  );
}
