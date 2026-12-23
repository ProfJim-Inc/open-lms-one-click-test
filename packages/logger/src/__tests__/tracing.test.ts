import { register } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { context, propagation, ROOT_CONTEXT, trace } from '@opentelemetry/api';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initTracing } from '../tracing.js';

// A real loader hook would wrap every module the test worker loads afterwards.
vi.mock('node:module', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  register: vi.fn(),
}));

const TRACEPARENT = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';

function startTracing(): NonNullable<ReturnType<typeof initTracing>> {
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318');
  const provider = initTracing({ serviceName: 'test-service' });
  if (!provider) {
    throw new Error('tracing did not start');
  }
  return provider;
}

const isRecording = (): boolean => {
  const span = trace.getTracer('test').startSpan('probe');
  span.end();
  return span.isRecording();
};

describe('initTracing', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(register).mockClear();
    trace.disable();
    context.disable();
    propagation.disable();
  });

  it('does nothing without OTEL_EXPORTER_OTLP_ENDPOINT', () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    expect(initTracing({ serviceName: 'test' })).toBeUndefined();
    expect(isRecording()).toBe(false);
    expect(register).not.toHaveBeenCalled();
  });

  it('starts the SDK when the endpoint is set', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318');
    const sdk = initTracing({ serviceName: 'test' });
    expect(sdk).toBeDefined();
    const span = trace.getTracer('test').startSpan('probe');
    expect(span.isRecording()).toBe(true);
    await sdk?.shutdown();
  });

  it('registers the ESM loader hook so modules imported later can be instrumented', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318');
    const sdk = initTracing({ serviceName: 'test' });
    expect(register).toHaveBeenCalledWith(
      '@opentelemetry/instrumentation/hook.mjs',
      expect.any(String),
    );
    await sdk?.shutdown();
  });

  it('tags spans with the service name', async () => {
    const provider = startTracing();
    const span = trace.getTracer('test').startSpan('probe') as unknown as {
      resource: { attributes: Record<string, unknown> };
    };
    expect(span.resource.attributes['service.name']).toBe('test-service');
    await provider.shutdown();
  });

  const token = 'x'.repeat(43);
  it.each([
    ['a video address', '/media/videos/not-a-real-token', '/media/videos/[Redacted]'],
    ['a SCORM launch', `/s/${token}/f/index.html`, '/s/[Redacted]/f/index.html'],
  ])(
    'keeps the token of %s out of the span, and leaves the rest alone',
    async (_of, path, kept) => {
      const provider = startTracing();
      const rest = { 'http.route': '/s/:token/session', 'server.port': 4000 };
      const attributes = { ...rest, 'url.path': path, 'url.full': `http://api:4000${path}?t=1` };
      const span = trace.getTracer('test').startSpan('GET', { attributes }) as unknown as {
        attributes: Record<string, unknown>;
      };
      expect(span.attributes).toEqual({
        ...rest,
        'url.path': kept,
        'url.full': `http://api:4000${kept}?t=1`,
      });
      await provider.shutdown();
    },
  );

  it('keeps both secrets of a cmi5 launch out of the span', async () => {
    const provider = startTracing();
    const token = 'x'.repeat(43);
    const key = `${'y'.repeat(22)}.${'z'.repeat(43)}`;
    const fetch = encodeURIComponent(`https://content.example.test/cmi5/fetch/${key}`);
    const attributes = {
      'url.path': `/cmi5/fetch/${key}`,
      'url.full': `http://content:4000/cmi5/play/${token}/index.html?fetch=${fetch}&actor=a`,
    };
    const span = trace.getTracer('test').startSpan('GET', { attributes }) as unknown as {
      attributes: Record<string, unknown>;
    };
    const left = encodeURIComponent('https://content.example.test/cmi5/fetch/');
    expect(span.attributes).toEqual({
      'url.path': '/cmi5/fetch/[Redacted]',
      'url.full': `http://content:4000/cmi5/play/[Redacted]/index.html?fetch=${left}[Redacted]&actor=a`,
    });
    await provider.shutdown();
  });

  it('keeps the token of an invite link out of the span, on the web and in the API', async () => {
    const provider = startTracing();
    const token = `${'a-b_'.repeat(10)}xyz`;
    const attributes = {
      'url.path': `/invite/${token}`,
      'url.full': `http://api:4000/invites/open/${token}?from=mail`,
      'http.target': `/invite/${token}/`,
      'http.route': '/invites/open/:token',
    };
    const span = trace.getTracer('test').startSpan('GET', { attributes }) as unknown as {
      attributes: Record<string, unknown>;
    };
    expect(span.attributes).toEqual({
      'url.path': '/invite/[Redacted]',
      'url.full': 'http://api:4000/invites/open/[Redacted]?from=mail',
      'http.target': '/invite/[Redacted]/',
      'http.route': '/invites/open/:token',
    });
    await provider.shutdown();
  });

  it.each([
    '/invite',
    '/invite/',
    '/invites',
    '/invites?page=2',
    '/invites/open',
    '/invites/open/',
    '/people/0b0e7a52-6f1c-4d0e-9d57-2f5f0c9a1e11/invite/resend',
    '/people/0b0e7a52-6f1c-4d0e-9d57-2f5f0c9a1e11/invite/cancel',
    '/invites/open/:token',
  ])('leaves %s alone, which holds no token', async (path) => {
    const provider = startTracing();
    const span = trace.getTracer('test').startSpan('GET', {
      attributes: { 'url.path': path },
    }) as unknown as { attributes: Record<string, unknown> };
    expect(span.attributes).toEqual({ 'url.path': path });
    await provider.shutdown();
  });

  it('keeps the active span across async work', async () => {
    const provider = startTracing();
    const span = trace.getTracer('test').startSpan('outer');
    const seen = await context.with(trace.setSpan(context.active(), span), async () => {
      await sleep(1);
      return trace.getActiveSpan();
    });
    expect(seen).toBe(span);
    await provider.shutdown();
  });

  it('continues a trace from an incoming traceparent header', async () => {
    const provider = startTracing();
    const incoming = propagation.extract(ROOT_CONTEXT, { traceparent: TRACEPARENT });
    expect(trace.getSpanContext(incoming)?.traceId).toBe('0af7651916cd43dd8448eb211c80319c');
    await provider.shutdown();
  });
});
