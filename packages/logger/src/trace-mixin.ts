import { trace } from '@opentelemetry/api';

export interface TraceFields {
  traceId?: string;
  spanId?: string;
}

export function traceMixin(): TraceFields {
  const span = trace.getActiveSpan();
  if (!span) {
    return {};
  }
  const { traceId, spanId } = span.spanContext();
  return { traceId, spanId };
}
