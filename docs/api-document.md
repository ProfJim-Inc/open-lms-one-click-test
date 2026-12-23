# The API document

The API describes itself as one OpenAPI 3.1 document. It is built when it is first asked for, from
the list of routes and the Zod shapes each route was declared with. Those are the same shapes the
route helper checks every request and answer against, so the paths, the access rules, the input
and the answer shapes cannot fall behind the code. Four things are written by hand on a route and
are only as right as their author: `statuses`, `errors`, `rawBody` and `sends` (see below). There is no generated file
in the repo.

## Where it is

- From a running install: `GET /openapi.json`, with the access token of any signed-in person.

  ```bash
  curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/openapi.json
  ```

- Without a server, a database or a sign-in:

  ```bash
  pnpm --filter "@open-lms/api..." build
  pnpm --silent --filter @open-lms/api openapi > openapi.json
  ```

  The first line builds the API and the workspace packages it reads. The second command ends
  with a non-zero status, and says why on standard error, when a route has something the document
  cannot say (see "What the document cannot say").

The document lists the routes the API it comes from really has. `/.well-known/jwks.json` exists only
on an install with a launch signing key, so it is in the served document there and never in the
printed one, which is made with no settings. The [connector](connectors.md) routes are the same:
they exist only while connectors are on.

The route needs sign-in on purpose. The shape of the API is not a secret (the code is open), but
each route open to anyone is a decision of its own, and this one has no need to be.

### Routes anyone may call

These need no sign-in. A test compares this list with the routes themselves.

- `/health`
- `/ready`
- `/.well-known/jwks.json`, only on an install with a launch signing key
- `/invites/open/{token}`, the page behind an invite link: the token in the address is the proof
- `/invites/open/{token}/password`, the first password of the account an invite made: the same
  token is the proof, and a password that is there already is never replaced
- `/media/videos/{token}`, where the token in the address is the credential

## Reading it

No viewer is shipped with the install. A viewer would be one more dependency served to every
customer, and the install loads nothing from the internet. Open `openapi.json` in any OpenAPI
viewer or editor plugin on your own machine; the file is all it needs.

## How a route gets into it

Adding the route with `api.route({ ... })` is the whole step. From that one declaration the
document takes:

| The route declares                 | The document says                                                                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `method`, `path`                   | The path with `{id}` for `:id`, an operation id (`get /people/:id` is `getPeopleById`), and a tag (the first part of the path)                                 |
| `access: 'public'`                 | `security: []`, `x-access: public`                                                                                                                             |
| `access: 'signed-in'`              | Bearer sign-in, `x-access: signed-in`                                                                                                                          |
| `access: 'people.read'`            | Bearer sign-in, `x-access: permission`, `x-permission: people.read`                                                                                            |
| `access: overUnits('people.read')` | The same, with `x-permission-over: unit`: held over the organisation or over one unit                                                                          |
| `access: anyOf(...)`               | Bearer sign-in, `x-access: any-permission`, `x-any-permission`: the list of permissions, one of which is enough, each with `over: unit` where a unit is enough |
| `params`                           | One path parameter per `{name}`, with its shape                                                                                                                |
| `query`                            | One query parameter per field; required unless it is optional or has a default                                                                                 |
| `body`                             | A JSON request body; required unless the shape accepts `{}`                                                                                                    |
| `rawBody: 'application/zip'`       | A required request body of that media type, with no shape: the handler reads the bytes itself                                                                  |
| `response`, `status`               | The answer shape under its status (200 unless the route says otherwise); 204, 205 and 304 have no body                                                         |
| `status` as a function             | The route must also list `statuses: [200, 503]`, every status the function can give                                                                            |
| `rawBody: 'image/png'`             | A body of that type, read by the handler itself instead of as JSON                                                                                             |
| `send`, `sends: ['image/png']`     | An answer of those types instead of JSON; the route must also list `statuses`                                                                                  |
| `errors: ['not_found']`            | The failures the handler itself answers, added to the ones below                                                                                               |

Every operation also says in words who may call it, in `description`.

### Failures

Every failure answers in one shape, `components.schemas.Error`. Which failures an operation lists
follows from how the route was declared, and each lists its codes in `x-error-codes`:

| Status | Codes                                                 | Listed when                                         |
| ------ | ----------------------------------------------------- | --------------------------------------------------- |
| 400    | `validation_failed`                                   | The route reads a path parameter, a query or a body |
| 400    | `bad_json`                                            | The route reads a JSON body                         |
| 413    | `payload_too_large`                                   | The route reads a JSON body                         |
| 401    | `unauthenticated`                                     | The route is not public                             |
| 403    | `not_registered`, `email_not_verified`, `deactivated` | The route is not public                             |
| 403    | `forbidden`                                           | The route needs a permission, or one of several     |
| 503    | `auth_unavailable`                                    | The route is not public                             |
| any    | whatever the route lists in `errors`                  | The handler answers them, for example `not_found`   |
| other  | any code                                              | Always: the `default` answer is the error shape     |

A public route that reads nothing lists only its own answer and `default`.

The rows above the last two are worked out from the declaration. `errors` is not: a handler that
answers `not_found` without listing it is still described, but only by `default`. Where a status
is both an answer and a failure (a 503 from `/ready`, say), the document offers both shapes.

### How Zod shapes are written

Shapes are converted by Zod's own `z.toJSONSchema`, which writes JSON Schema 2020-12, the dialect
OpenAPI 3.1 uses. What a caller sends is described as it is sent (before defaults and transforms);
what the API answers is described as it is answered.

| Shape                                                   | In the document                                                 |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| `z.guid()`, `z.uuid()`                                  | `string` with `format: uuid`                                    |
| `z.enum([...])`, `z.literal(...)`                       | `enum`, `const`                                                 |
| `.optional()`                                           | Not in `required`                                               |
| `.nullable()`                                           | `type: [..., "null"]`, or `anyOf` with `null` for a richer type |
| `.default(x)`                                           | Not required when sent, always present in an answer             |
| `z.coerce.number()` in a query                          | The type it becomes (`number`, `integer`)                       |
| `.transform()` on input                                 | What is sent, not what it turns into                            |
| `.refine()`                                             | The base type; the extra rule has no JSON Schema form           |
| `z.date()` in an answer, `z.coerce.date()` in input     | `string` with `format: date-time`                               |
| A shape with `.meta({ id })`, a shape that nests itself | Held once under `components.schemas` and referred to            |

A default value itself is shown only when it is a number, true or false, `null`, an empty list or
object, or one of the field's listed values. Zod works a default out when the document is built,
so any other default is left out: free text could be configuration (an address read from the
environment), and a value made when asked (an id, the time) would change with every build.

A shape with an id that reads differently when sent and when answered (a default does that) is
held twice: `Person` for the first use the document meets and `PersonInput` or `PersonOutput` for
the other direction. A different shape under a name already taken gets a number (`Person_2`).

Path and query values arrive as text, and a query value given more than once arrives as a list.
Write those shapes for text: `z.coerce.number()`, `z.stringbool()`, and for a value that may
repeat `z.union([z.string(), z.array(z.string())])` or a `z.preprocess` that makes the list.

### What the document cannot say

Building the document never throws, so a shape can never stop the API from starting. Instead the
builder returns a list of problems, and a test (`apps/api/src/openapi/__tests__/app-document.test.ts`) fails
while the real app has any. A problem is one of:

- a shape with no JSON form: a bigint, a map, a set, a custom check, a transform on an answer
  (it is written as "any value");
- a `z.date()` in input, which no JSON value can satisfy (use `z.coerce.date()`);
- `z.coerce.boolean()` in a path or query, which reads the text `false` as true (use `z.stringbool()`);
- in a path or query, a part text can never match: `z.number()` or `z.boolean()` without a
  coercion, a field that is a plain list, or a field that is an object (a part after
  `z.preprocess` is not checked, because the shape reads the text itself);
- a shape Zod refuses to describe at all, such as two different shapes under one id in one route
  (it is written as "any value");
- a body that is not an object or a list, or that also takes text, a number or null, which the JSON
  reader refuses;
- a query shape that is not an object, a `params` shape that is not one plain object (a union, say,
  whose rules for each path value would be lost), or a `params` field the path does not have;
- a `status` function or a `send` without `statuses`, a `send` without `sends`, a `body` beside a
  `rawBody`, `statuses` beside a fixed `status`, or a listed status
  that is not a whole number from 200 to 599;
- a path with a wildcard, an optional part, a quoted name or an escape, which OpenAPI cannot write;
- two routes that would get the same operation id, the same method and path twice, or one path
  under two parameter names, whatever the methods;
- an access rule of a kind the document does not know, one with an empty permission, or an `anyOf`
  with such a rule in it.

The same test file checks that the document is valid OpenAPI 3.1, that every reference points
inside it, that it carries no example that looks like a real address or token, that it is the
same bytes each time it is built, and that what `/health`, `/ready`, `/me` and `/openapi.json`
really answer matches what it says. `live-answers.test.ts` beside it does the last check for a
route with a path value, a query, a body and a permission, which the real app does not have yet.

Not checked: that a handler lists every failure it answers in `errors`, that `rawBody` and `sends` name the right types, and that a `status`
function gives only the statuses it lists.
