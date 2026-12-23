import { useTheme } from '@mui/material/styles';
import { useMediaMatch } from '../../internal';
import type { ShellLayout, ShellNavMode } from './AppShell.types';
import { phoneShellQuery } from './shellMedia';
import { resolveLayout } from './shellModel';

/** The shell layout for the current viewport, unless `mode` forces one. */
export function useViewportLayout(mode: ShellNavMode): ShellLayout {
  const theme = useTheme();
  const phone = useMediaMatch(phoneShellQuery(theme));
  const wide = useMediaMatch(`(min-width:${theme.maker.additive.shell.wideMin}px)`);
  return resolveLayout(mode, { phone, wide });
}
