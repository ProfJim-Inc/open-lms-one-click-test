import { createContext, useContext } from 'react';
import type { ShellLayout } from './AppShell.types';

export const ShellLayoutContext = createContext<ShellLayout>('full');

/** The layout of the nearest `AppShell`, so slots can adapt (compact account on phone). */
export function useShellLayout(): ShellLayout {
  return useContext(ShellLayoutContext);
}
