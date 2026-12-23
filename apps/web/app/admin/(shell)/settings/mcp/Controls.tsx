'use client';
import { styled } from '@mui/material/styles';
import type { McpSettings, UpdateMcpSettings } from '@open-lms/contracts';
import {
  ConfirmDialog,
  CopyButton,
  Lozenge,
  Notice,
  SectionCard,
  Switch,
} from '@open-lms/maker-ui';
import { useId, useRef, useState } from 'react';
import { saveMcp } from './actions';

const Address = styled('div')(({ theme }) => ({
  display: 'flex',
  gap: theme.maker.space.md,
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  overflowWrap: 'anywhere',
  ...theme.typography.bodySm,
  '& code': { display: 'block', marginTop: theme.maker.space.xs },
}));
const LABELS = { enabled: 'Organisation access', chatgpt: 'ChatGPT', claude: 'Claude' };
type Setting = keyof typeof LABELS;
const ERRORS = {
  conflict: 'Another admin changed these settings. Reload to see the latest version.',
  refused: 'Access has changed. Reload to check your permissions and server settings.',
  failed: 'We could not confirm the change. Reload to check the current settings.',
};
function changes(
  { enabled, chatgpt, claude, version }: McpSettings,
  key: Setting,
): UpdateMcpSettings {
  return { enabled, chatgpt, claude, version, [key]: !{ enabled, chatgpt, claude }[key] };
}

const providers = ['chatgpt', 'claude'] as const;
type Tool = (typeof providers)[number];
function consequence(key: Setting, current: McpSettings) {
  const on = !current[key];
  if (key === 'enabled') {
    const restored = providers.filter((id) => current[id]).map((id) => LABELS[id]);
    return on
      ? (restored.join(' and ') || 'No tools') + ' will regain access.'
      : 'Both tools will lose access. Your choices for each tool will be kept.';
  }
  return on
    ? 'Learners can share their own profile, courses and progress with ' +
        LABELS[key] +
        ' after signing in and giving consent.'
    : 'Learners will lose access to their learning data through ' + LABELS[key] + '.';
}

function ConnectionUrl({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <Address>
      <div>
        MCP connection URL<code>{url}</code>
      </div>
      <CopyButton
        label="Copy URL"
        text={url}
        onError={() => setFailed(true)}
        onCopied={() => setFailed(false)}
      />
      {failed ? <span role="alert">Select the URL and copy it manually.</span> : null}
    </Address>
  );
}

function usePreferences(settings: McpSettings) {
  const [current, setCurrent] = useState(settings);
  const [asked, setAsked] = useState<Setting | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  async function confirm() {
    if (!asked || sending.current) {
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const result = await saveMcp(changes(current, asked));
      if (result.kind === 'saved') {
        setCurrent(result.settings);
      } else {
        setError(ERRORS[result.kind]);
      }
    } catch {
      setError(ERRORS.failed);
    } finally {
      setBusy(false);
      sending.current = false;
      setAsked(null);
    }
  }
  return { current, asked, setAsked, busy, error, confirm };
}
type Preferences = ReturnType<typeof usePreferences>;

/** Why nobody can switch a tool now, whatever its own choice is. */
function blockedBy({ serverEnabled, enabled }: McpSettings): string | null {
  if (!serverEnabled) {
    return 'Turned off on this server.';
  }
  return enabled ? null : 'Turn on Organisation access first.';
}

function ToolCard({ tool, state }: { tool: Tool; state: Preferences }) {
  const reasonId = useId();
  const reason = blockedBy(state.current);
  return (
    <SectionCard
      title={LABELS[tool]}
      description={
        <>
          Allow learners to connect {LABELS[tool]}.{reason ? ' ' : null}
          {reason ? <span id={reasonId}>{reason}</span> : null}
        </>
      }
      actions={switchFor(state)(tool, reason ? reasonId : undefined)}
    />
  );
}

function switchFor({ current, busy, error, setAsked }: Preferences) {
  const active = current.serverEnabled && current.enabled;
  return (key: Setting, reasonId?: string) => {
    const on = active && current[key];
    return (
      <Toggle>
        <span aria-hidden="true">{on ? 'On' : 'Off'}</span>
        <Switch
          aria-label={LABELS[key]}
          aria-describedby={reasonId}
          checked={on}
          disabled={busy || !!error || !current.serverEnabled || (!active && key !== 'enabled')}
          onChange={() => setAsked(key)}
        />
      </Toggle>
    );
  };
}

function AccessCards(state: Preferences) {
  const { current } = state;
  const active = current.serverEnabled && current.enabled;
  const button = switchFor(state);
  return (
    <>
      <SectionCard
        title={
          <>
            Organisation access <Lozenge tone="neutral">Read only</Lozenge>
          </>
        }
        actions={button('enabled')}
        description={
          current.serverEnabled
            ? 'Allow learners to connect external tools to their LMS account.'
            : 'MCP is unavailable on this server. Contact the deployment administrator.'
        }
      >
        {active && !state.error && current.url ? <ConnectionUrl url={current.url} /> : null}
      </SectionCard>
      {providers.map((key) => (
        <ToolCard key={key} tool={key} state={state} />
      ))}
    </>
  );
}
const Toggle = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  ...theme.typography.bodySm,
}));
export function Controls({ settings }: { settings: McpSettings }) {
  const state = usePreferences(settings);
  const { current, asked, error, busy, confirm, setAsked } = state;
  const verb = asked && current[asked] ? 'Turn off' : 'Turn on';
  return (
    <>
      {error ? (
        <Notice tone="warning">
          <span role="alert">{error}</span> <a href="/admin/settings/mcp">Reload</a>
        </Notice>
      ) : null}
      <AccessCards {...state} />
      {asked && (
        <ConfirmDialog
          open
          loading={busy}
          title={verb + ' ' + LABELS[asked] + '?'}
          message={consequence(asked, current)}
          confirmLabel={verb}
          onClose={() => setAsked(null)}
          onConfirm={() => void confirm()}
        />
      )}
    </>
  );
}
