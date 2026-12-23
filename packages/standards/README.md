# @open-lms/standards

Reads e-learning packages and runs their content's API. It covers SCORM 1.2 and SCORM 2004
(2nd, 3rd and 4th edition), xAPI 1.0.3 statement checks (with the xAPI 2.0 context additions as
an option) and cmi5. The LTI 1.3 messages and checks are in `src/lti`.

The code is plain TypeScript with no network or file access. The host reads the package files
and stores the attempt state.

## An attempt has a size limit

SCORM 2004 content can record a great deal, so one attempt holds at most
`SCORM2004_MAX_STATE_LENGTH` characters (125,000,000) in all its values together. That keeps
every size the standard guarantees, all at once, which is a little under 124 million.

- `SetValue` refuses a value that does not fit: it returns the string `"false"` with
  error 351, says why in `GetDiagnostic`, and leaves the state as it was. As the standard
  requires, every such result is a string, and `"false"` is truthy, so compare it:

  ```ts
  if (api.SetValue('cmi.suspend_data', data) === 'false') {
    console.warn(api.GetLastError(), api.GetDiagnostic(''));
  }
  ```

- `isScorm2004AttemptState` is false for a state over the limit, and a launch refuses one.

The limit counts characters, not bytes. The size as JSON in UTF-8 depends on what writes it:

- `JSON.stringify` uses one byte for plain ASCII text, two for a quote, a backslash or a line
  break, up to four for other text, and six for a control character.
- A serializer that escapes everything outside ASCII uses up to twelve, because it writes a
  character such as an emoji as two `\uXXXX` escapes.

The field names come on top.

SCORM 1.2 refuses a value that is too long instead of cutting it, and sets no number of records an
LMS must keep. An attempt holds at most 400 objectives and 1000 interactions, and an interaction
at most 40 objective ids and 40 correct responses. `LMSSetValue` refuses more: it returns the
string `"false"` with error 101. A full attempt is about 22 MB as JSON when its text is ASCII.

## SCORM content is launched only from the package

A resource `href` must be a path inside the package. The package format allows an `href` that
is a web address, but this LMS does not launch one, for two reasons:

- The LMS serves and checks the content of a package. It cannot vouch for a page on another
  site.
- SCORM content finds the API through `window.parent` or `window.opener`. A page from another
  origin cannot reach it, so the content would run but nothing would be recorded.

A web address on a resource is a warning (`href-on-web`), not an error. The rest of the package
is still read. An item that launches such a resource gets the warning `launch-on-web` and is not
launchable. If no other item can be launched, the package is refused with `no-launchable-item`.

Any other address is refused with the error `unsafe-href`. This covers a path that climbs out
of the package, a path from the server root, and `javascript:`, `data:` or `file:` addresses.

A cmi5 AU may be on the web: it finds the LMS through its launch URL, not through a window. Such
an AU gets a warning and stays launchable.

## xAPI and cmi5: what the host must do

This package decides; the host stores. The order of calls for one cmi5 launch is:

1. `startCmi5Registration` when the learner is enrolled. Record the statements it returns.
2. `buildCmi5LaunchData`, `launchCmi5Au` and `issueCmi5FetchGrant`. Record the statements, then
   write the launch data to the State API, then open the URL from `buildCmi5LaunchUrl`.
3. `redeemCmi5FetchGrant` when the AU posts to the fetch URL.
4. For each xAPI request, `cmi5SessionOpen` and `authorizeCmi5Request`.
5. For statements, `validateXapiStatements`, then `checkCmi5Statements`. Record the statements the
   AU sent and the satisfied statements returned.

Four things the package cannot do for the host:

- **Compare and set.** Registrations and fetch grants carry a `revision`. Store a new one only if
  the stored revision is still the one that was read. Otherwise two requests at once could both
  redeem a fetch URL or both send `passed`.
- **Retries.** Leave out statements already stored with the same id and content before calling
  `checkCmi5Statements`, or a retried request is refused for repeating a verb.
- **Token lifetime.** Make it longer than the longest session. The fetch URL works once, so an AU
  whose token runs out cannot get another.
- **Signed statements.** `signed: true` means a signature is attached, not that it was checked.
