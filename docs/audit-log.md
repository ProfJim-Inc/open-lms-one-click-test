# Audit log

The audit log says who changed what, and when. Open it at **Settings > Audit log**. Admins, IT
admins and auditors can read it. Nobody can change or delete a record from the LMS.

## What is recorded

- People: added, imported from a file, changed, deactivated and reactivated, by hand or by the directory sync
- Roles: given and removed, for the whole organization or for one unit
- Sign-in groups that give a role
- Groups: made, changed and deleted, by hand or by the directory sync, and how many people were added
  or removed. Each person added or removed by hand has a record too, so you can find it by person
- Teams and divisions, and the people placed in them
- Courses: created, changed, published, unpublished and deleted
- People enrolled in a course by hand, and enrollments taken back by hand
- Course packages (SCORM and cmi5), changes to a course's modules, and enrollment rules
- Video uploads, and the course a video is put in or taken out of
- Learning paths: their courses, and who they are assigned to
- Items in the content library
- What a coach or roleplay may read about a learner
- LTI tools and keys, directory sync tokens, assistant (MCP) settings and the first setup

A record names the fields that changed, never what was in them. "Changed: name" does not say the
old or the new name.

There is one exception. When a course, a learning path, a team or division, or a group is deleted,
the record keeps the name it had, so you can still see what it was. A person's name is never kept.
What was deleted before this was added stays without a name.

## What is not recorded

- Which people the directory sync puts in a group or takes out: only how many
- Who an enrollment rule or a learning path enrolls. The rule or the path itself is recorded
- Reading: opening a page, or a coach reading a learner's data, leaves no record

## Find a record

Filter by kind of action, by who made the change, by who it was made to, and by day. The filters
are in the address, so you can send a filtered view to another admin. A search that takes too long
stops and offers the last 7 days.

## Save as a file

**Export CSV** saves every record the filters leave, not only the page on screen.

- One file holds up to 10,000 records. With more, or when the search takes too long, nothing is
  saved and the page asks you to narrow the search. The file is never cut short without saying so.
- Times are in UTC. Actions have their stored names, such as `role.given`.
- The last column names the course someone was enrolled in or taken out of, or the group they
  were added to or removed from.
- Text that a spreadsheet could run as a formula starts with an apostrophe, so it stays text.
- An export is written to the API's own log ("audit log exported"), not to the audit log.

A script can get the same file from `GET /audit-events/export`, with the filters of
`GET /audit-events` and the token of someone who may read the log:

```bash
curl --fail -H "Authorization: Bearer $TOKEN" \
  "$API_URL/audit-events/export?action=role.given&from=2026-12-01T00:00:00Z" -o audit-log.csv
```
