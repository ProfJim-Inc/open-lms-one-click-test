import { type Attributes } from '@opentelemetry/api';
import { type Span, type SpanProcessor } from '@opentelemetry/sdk-trace';

/**
 * Whoever holds the token in one of these addresses plays the video, plays the course as its
 * learner, or, for an invite link on the web or in the API, joins as the person invited. A cmi5
 * launch has two tokens, and one of them is in the query of the other's address, with its slashes
 * encoded.
 */
const SECRET_PATH =
  /((?:\/|%2F)(?:media(?:\/|%2F)videos(?:\/|%2F)|(?:s|invite|invites(?:\/|%2F)open|cmi5(?:\/|%2F)(?:play|fetch))(?:\/|%2F)(?=[\w.-]{43})))[^/?#\s&%]+/gi;

/** An address without the secrets in its path. For anything that writes an address down. */
export const hidden = (value: string): string => value.replace(SECRET_PATH, '$1[Redacted]');

function redacted(attributes: Attributes): Attributes {
  const changed = Object.entries(attributes).filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === 'string' && hidden(entry[1]) !== entry[1],
  );
  return Object.fromEntries(changed.map(([name, value]) => [name, hidden(value)]));
}

/** Takes secrets out of the addresses on a span as it starts, before any exporter sees it. */
export const redactAddresses: SpanProcessor = {
  onStart: (span: Span) => void span.setAttributes(redacted(span.attributes)),
  onEnd: () => undefined,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
