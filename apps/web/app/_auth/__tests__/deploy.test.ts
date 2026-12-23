// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REQUIRED_IN_PRODUCTION } from '../session';

interface Service {
  environment?: Record<string, string>;
  ports?: string[];
}

const COMPOSE_FILE = new URL('../../../../../deploy/compose/docker-compose.yml', import.meta.url);
const compose = parse(readFileSync(COMPOSE_FILE, 'utf8')) as { services: Record<string, Service> };
const web = compose.services.web;

describe('the Compose install of the web app', () => {
  it.each(REQUIRED_IN_PRODUCTION)('sets %s', (name) => {
    expect(web?.environment?.[name]).toBeTruthy();
  });

  it('points the web app at the API service, on the port the API listens on', () => {
    const address = new URL(web?.environment?.API_BASE_URL ?? 'http://missing');
    const api = compose.services[address.hostname];
    expect(api, `a service named ${address.hostname}`).toBeDefined();
    const listening = (api?.ports ?? []).map((mapping) => mapping.split(':').at(-1));
    expect(listening).toContain(address.port);
  });
});
