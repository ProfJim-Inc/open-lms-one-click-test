import importPlugin from 'eslint-plugin-import';
import { REPO_ROOT } from './files.mjs';

// Absolute globs, because turbo runs ESLint from each package directory.
const TS_PROJECTS = ['apps/*/tsconfig.json', 'packages/*/tsconfig.json'].map(
  (glob) => `${REPO_ROOT}${glob}`,
);

export const cycleRules = {
  plugins: { import: importPlugin },
  settings: {
    // Brings the TS extensions and parser; without them the plugin skips .ts files when following imports.
    ...importPlugin.flatConfigs.typescript.settings,
    'import/resolver': { typescript: { project: TS_PROJECTS, noWarnOnMultipleProjects: true } },
  },
  rules: {
    // The SCC shortcut crashes on files not yet on disk (editor buffers, lintText); the repo is small.
    'import/no-cycle': ['error', { ignoreExternal: true, disableScc: true }],
  },
};
