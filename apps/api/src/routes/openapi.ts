import { z } from 'zod';
import { type Api } from '../http/route.js';
import { buildApiDocument, type ApiDocument } from '../openapi/document.js';

// Loose: the answer is passed through this shape, and every other field of the document must stay.
const OpenApiDocument = z.looseObject({
  openapi: z.string(),
  info: z.looseObject({ title: z.string(), version: z.string() }),
  paths: z.record(z.string(), z.unknown()),
});

export function registerOpenApiRoutes(api: Api): void {
  let built: ApiDocument | undefined;
  /** Every route of this API as an OpenAPI 3.1 document, built once from what each route declared. */
  api.route({
    method: 'get',
    path: '/openapi.json',
    access: 'signed-in',
    response: OpenApiDocument,
    handler: () => (built ??= buildApiDocument(api.routes).document),
  });
}
