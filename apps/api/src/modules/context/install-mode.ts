import { type InstallMode } from './build-context-packet.js';

const INSTALL_MODES: readonly InstallMode[] = ['connected', 'internal-only'];

const isInstallMode = (value: unknown): value is InstallMode =>
  INSTALL_MODES.some((mode) => mode === value);

/** A known mode as given; anything else is `internal-only`, so a typo never sends data out. */
export function installModeOf(value: unknown): InstallMode {
  return isInstallMode(value) ? value : 'internal-only';
}

/** The install's mode from `CONTEXT_INSTALL_MODE`; unset or unknown is `internal-only`. */
export function contextInstallMode(env: Readonly<Record<string, string | undefined>>): InstallMode {
  return installModeOf(env.CONTEXT_INSTALL_MODE);
}
