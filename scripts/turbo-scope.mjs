// Root files every package reads, which turbo --affected maps only to the root package.
// turbo.json and packages/config/** are absent: --affected already widens those itself.
const SHARED_ROOT_FILES = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^tsconfig[^/]*\.json$/,
  /^eslint\.config\.mjs$/,
  /^\.nvmrc$/,
  /^\.github\/workflows\/ci\.yml$/,
];

const EVERYTHING = '';
const AFFECTED = '--affected';

const isSharedRootFile = (file) => SHARED_ROOT_FILES.some((pattern) => pattern.test(file));

/**
 * Extra turbo arguments for CI: `--affected` on a PR, nothing (every package) on main
 * or when the PR touches a shared root file. `changedFiles` is null without a PR base.
 */
export function turboScope(changedFiles) {
  if (changedFiles === null) {
    return { args: EVERYTHING, reason: 'no PR base: running every package' };
  }
  const shared = changedFiles.find(isSharedRootFile);
  if (shared) {
    return {
      args: EVERYTHING,
      reason: `${shared} is shared by every package: running every package`,
    };
  }
  return { args: AFFECTED, reason: 'running only affected packages and their dependents' };
}
