'use client';

import { createContext, useContext, useMemo, type JSX, type ReactNode } from 'react';
import type { ShellEntry, ShellGroup } from './shell-model';

const ShellMenuContext = createContext<readonly ShellEntry[]>([]);

/** Hands the page the entries the shell's menu shows, so the two never show different views. */
export function ShellMenuProvider(props: {
  groups: readonly ShellGroup[];
  children: ReactNode;
}): JSX.Element {
  const { groups, children } = props;
  const entries = useMemo(() => groups.flatMap((group) => [...group.entries]), [groups]);
  return <ShellMenuContext.Provider value={entries}>{children}</ShellMenuContext.Provider>;
}

/** The entries the shell's menu shows right now. */
export function useShellMenu(): readonly ShellEntry[] {
  return useContext(ShellMenuContext);
}
