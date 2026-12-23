import { createApp } from '../app.js';
import { type RouteInfo } from '../http/route.js';
import { printApiDocument } from './print.js';

// Prints the API document without a server, a database or a sign-in: `pnpm openapi > openapi.json`.
printApiDocument(createApp().locals.routes as RouteInfo[]);
