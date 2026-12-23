import { readFileSync } from 'node:fs';

/** A theme's `messages_en.properties` as key → raw value. */
export function readMessages(path) {
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  return new Map(
    lines
      .filter((line) => line.trim() && !/^\s*[#!]/.test(line))
      .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1)]),
  );
}

/**
 * What a person reads: Keycloak runs every message through Java's MessageFormat, where a pair of
 * single quotes is one, a lone one hides the text after it, and {0} is the first value.
 */
export function formatMessage(raw, values = []) {
  return raw.replace(/''|'([^']*)(?:'|$)|\{(\d+)\}/g, (found, quoted, at) => {
    if (found === "''") {
      return "'";
    }
    return at === undefined ? quoted : String(values[Number(at)] ?? found);
  });
}
