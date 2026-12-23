import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { context, ROOT_CONTEXT, trace, TraceFlags } from '@opentelemetry/api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../create-logger.js';
import { captureLogs } from '../testing.js';

const SPAN = {
  traceId: '0af7651916cd43dd8448eb211c80319c',
  spanId: 'b7ad6b7169203331',
  traceFlags: TraceFlags.SAMPLED,
};

describe('trace mixin', () => {
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  });
  afterAll(() => {
    context.disable();
  });

  it('adds traceId and spanId inside an active span', () => {
    const capture = captureLogs();
    const logger = createLogger({ service: 'test', destination: capture.stream });
    const active = trace.setSpan(ROOT_CONTEXT, trace.wrapSpanContext(SPAN));
    context.with(active, () => logger.info('inside'));
    expect(capture.lines()[0]).toMatchObject({ traceId: SPAN.traceId, spanId: SPAN.spanId });
  });

  it('adds nothing outside a span', () => {
    const capture = captureLogs();
    createLogger({ service: 'test', destination: capture.stream }).info('outside');
    const [line] = capture.lines();
    expect(line).not.toHaveProperty('traceId');
    expect(line).not.toHaveProperty('spanId');
  });
});
