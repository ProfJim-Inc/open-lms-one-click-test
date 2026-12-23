import { type ZodType } from 'zod';
import { type ErrorCode } from '@open-lms/contracts';
import { type RouteInfo } from './route.js';

/** What a route was declared with besides who may call it. The API document is built from it. */
export interface RouteShapes {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
  response: ZodType;
  status?: number | ((result: never) => number);
  /** The media type of a body the handler reads itself, from `raw`. */
  rawBody?: string;
  /** Set by a route that answers with something other than JSON. */
  send?: unknown;
  /** The media types `send` can answer with. */
  sends?: readonly string[];
  /** Every status a `status` function or `send` can answer; the API document cannot read those. */
  statuses?: readonly number[];
  /** The failures the handler itself answers, such as `not_found`; the API document lists them. */
  errors?: readonly ErrorCode[];
}

/** What a route says only for the document's sake. */
export type ForTheDocument = Pick<RouteShapes, 'statuses' | 'errors' | 'rawBody' | 'sends'>;

// Beside the list, not in its entries, so the list stays plain data that can be compared and sent.
const declared = new WeakMap<RouteInfo, RouteShapes>();

/** Keeps a route's shapes beside it, and gives the route back to go in the list. */
export const keepShapes = (route: RouteInfo, shapes: RouteShapes): RouteInfo => {
  declared.set(route, shapes);
  return route;
};

export const shapesOf = (route: RouteInfo): RouteShapes | undefined => declared.get(route);
