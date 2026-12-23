import { build } from 'esbuild';

// The player page loads its script over the learner's connection. Module by module, each one is
// only found once the one before it is there, so a slow connection pays for every level of them.
const { metafile } = await build({
  entryPoints: ['dist/scorm/player/boot.js'],
  outfile: 'dist/scorm-player.js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  // A package in the page is a mistake: left out of the bundle, it is found below.
  packages: 'external',
  metafile: true,
  logLevel: 'warning',
});

const missing = Object.values(metafile.outputs).flatMap(({ imports }) => imports);
if (missing.length > 0) {
  throw new Error(`the player page cannot load ${missing.map(({ path }) => path).join(', ')}`);
}
