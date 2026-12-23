import { type RouteInfo } from '../http/route.js';

// The names Express takes: a letter of any script, `_` or `$`, then digits as well.
const PARAMETER = /:([$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*)/gu;
// Express also takes wildcards (`*rest`), optional groups (`{/:id}`), quoted names (`:"a-b"`) and
// escapes (`\\:`). A path template has none of them, so what is left after the plain parameters
// must be free of their marks.
const NO_TEMPLATE_FORM = /[*{}:"\\]/;

export interface DescribedPath {
  /** The path the OpenAPI way: `/people/{id}`. */
  template: string;
  parameters: string[];
  describable: boolean;
}

export function describePath(path: string): DescribedPath {
  return {
    template: path.replace(PARAMETER, '{$1}'),
    parameters: [...path.matchAll(PARAMETER)].map((match) => match[1]),
    describable: !NO_TEMPLATE_FORM.test(path.replace(PARAMETER, '')),
  };
}

const segmentsOf = (path: string): string[] => path.split('/').filter(Boolean);

const pascal = (text: string): string =>
  text
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');

/** `get /people/:id` is `getPeopleById`: the same route always gets the same name. */
export function operationIdOf({ method, path }: Pick<RouteInfo, 'method' | 'path'>): string {
  const words = segmentsOf(path).map((segment) =>
    segment.startsWith(':') ? `By${pascal(segment)}` : pascal(segment),
  );
  return `${method}${words.join('') || 'Root'}`;
}

/** `/people/{id}` and `/people/{personId}` are one path to OpenAPI. */
export const withoutNames = (template: string): string => template.replace(/\{[^}]*\}/g, '{}');

export function tagOf(path: string): string {
  const [first] = segmentsOf(path);
  return first && /^[A-Za-z0-9]/.test(first) ? first : 'root';
}
