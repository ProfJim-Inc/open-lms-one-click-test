import { expect, type APIRequestContext } from '@playwright/test';
import type { PackageSeen, PackagesControl } from '../mock-api/package-uploads';
import { MOCK_API_PORT } from '../mock-api/personas';

const MOCK_API_URL = `http://localhost:${MOCK_API_PORT}`;

/** Holds back, refuses or adds notes to the packages of one test. */
export async function controlPackages(
  request: APIRequestContext,
  token: string,
  command: PackagesControl,
): Promise<void> {
  const response = await request.post(`${MOCK_API_URL}/__packages/control`, {
    params: { token },
    data: command,
  });
  expect(response.ok(), 'mock API took the command').toBe(true);
}

interface PackagesLog {
  /** Every package that reached the API whole, in order. */
  seen: PackageSeen[];
  /** How many were cut off on the way. */
  cut: number;
}

export async function packagesLog(request: APIRequestContext, token: string): Promise<PackagesLog> {
  const response = await request.get(`${MOCK_API_URL}/__packages/log`, { params: { token } });
  expect(response.ok(), 'mock API answered').toBe(true);
  return (await response.json()) as PackagesLog;
}

export const packagesSeen = async (
  request: APIRequestContext,
  token: string,
): Promise<PackageSeen[]> => (await packagesLog(request, token)).seen;
