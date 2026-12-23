import type { AdminMenuEntry } from './menu';

/**
 * Admin screens owned by other modules (assessments, branding, analytics).
 *
 * To add one:
 * 1. Add an entry here: key, label, path under /admin, icon, the permission that shows it, summary.
 * 2. Create `app/admin/(shell)/<path>/page.tsx` whose default export is `adminPage('<key>', ...)`.
 *
 * Nothing inside the shell changes. The menu tests fail if either half is missing.
 */
export const MODULE_ENTRIES: readonly AdminMenuEntry[] = [];
