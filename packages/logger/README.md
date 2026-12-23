# @open-lms/logger

Structured logs for the API and its modules: JSON lines on stdout (pino), sensitive fields
redacted by default, one line per HTTP request, and OpenTelemetry tracing that stays off until
an operator turns it on. Audit trails are not logs: each module keeps those in its own tables.

## Use

```ts
// src/instrument.ts, preloaded: node --import ./dist/instrument.js dist/index.js
initTracing({ serviceName: 'open-lms-api' });

// src/index.ts
import './instrument.js';
import { createLogger, httpLogger } from '@open-lms/logger';

const logger = createLogger({ service: 'api' });
app.use(httpLogger(logger));
logger.info({ port }, 'api listening');

// In a module:
const log = logger.child({ module: 'personalization' });
log.debug({ courseId }, 'ranked next lessons');
```

- `createLogger({ service, level? })`: every line carries `service`, and `traceId`/`spanId` when
  it is written inside an active span.
- `httpLogger(logger)`: Express middleware. One line per request with `method`, `route` (the
  matched pattern, such as `/courses/:id`; the path without its query string when nothing
  matched), `status` and `durationMs`. 4xx lines are `warn`, 5xx lines are `error`. It never
  logs bodies, headers or query strings, and skips the `/health` and `/ready` probes.
  Handlers can log with the request id through `req.log`.
  `httpLogger(logger, fields)` adds what `fields(req, res)` returns to that line, read when the
  request ends (the API adds the caller's id). A request that already has `req.id` keeps it as `reqId`.
- `initTracing({ serviceName })`: see below. Run it in a preload. ESM loads every static import
  before any code runs, so a plain `import './instrument.js'` at the top of `index.ts` is too
  late for Express. HTTP spans and log trace ids still work then, but Express spans are missing.
- Tests: `captureLogs()` from `@open-lms/logger/testing` gives a destination stream and the
  parsed lines, so a test can assert on logs without touching stdout.

Logs are JSON only. For readable lines while developing, pipe them through a formatter you
already have, such as `pino-pretty`; the package adds no pretty printer.

## Environment

| Variable                      | Default                                           | Effect                                                          |
| ----------------------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| `LOG_LEVEL`                   | `info`, or `debug` when `NODE_ENV=development`    | `trace`, `debug`, `info`, `warn`, `error`, `fatal` or `silent`  |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset: tracing is off and nothing leaves the host | OTLP/HTTP collector base URL, e.g. `http://otel-collector:4318` |

With the endpoint set, `initTracing` starts a trace-only OpenTelemetry provider
(`@opentelemetry/sdk-trace`) with the HTTP and Express instrumentations, W3C `traceparent`
propagation and a batch OTLP/HTTP exporter. It exports no metrics or logs. The exporter's
`OTEL_EXPORTER_OTLP_*` variables, such as `OTEL_EXPORTER_OTLP_HEADERS`, still apply. Sampler
and batch settings (`OTEL_TRACES_SAMPLER`, `OTEL_BSP_*`) do not: every span is sampled and
batched with the defaults.

## Redaction

Spans lose the token in a `/media/videos/<token>` or `/s/<token>` address when they start
(`src/span-redaction.ts`), because those addresses play a video or a SCORM course without signing
in. Request log lines carry the route instead.

The paths live in `src/redact-paths.ts`. Each is censored to `"[Redacted]"`, at the top level
and one level down (`email` and `user.email`):

| Group          | Fields                                                             |
| -------------- | ------------------------------------------------------------------ |
| Emails         | `email`                                                            |
| Headers        | `headers.authorization`, `headers.cookie`, `headers["set-cookie"]` |
| Tokens         | `token`, `accessToken`, `refreshToken`, `idToken`                  |
| Passwords      | `password`                                                         |
| Packet context | `packet.context` (free text about a learner)                       |

Redaction matches field names, not values: an email inside a message string is not caught, so
never interpolate personal data into messages. Log ids instead.
