import { type RouteInfo } from '../http/route.js';
import { buildApiDocument } from './document.js';

/** Writes the document to standard output and what it could not say to standard error. */
export function printApiDocument(routes: readonly RouteInfo[]): void {
  const { document, problems } = buildApiDocument(routes);
  for (const { where, problem } of problems) {
    process.stderr.write(`${where}: ${problem}\n`);
  }
  process.stdout.write(`${JSON.stringify(document, null, 2)}\n`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}
