# Analytics

`/admin/analytics` shows how learning is going: how many people enrolled and finished, day by day,
by team and by course. It opens for anyone whose role has the `progress.read` permission.

## Who sees what

- **With `progress.read` across the organization:** everyone's numbers, and the list of courses.
- **With `progress.read` over some teams only:** the numbers of those teams and the teams below
  them. The list of courses is not shown, on the page or in the file.

The API decides this. A team outside someone's reach answers 404, as a team that does not exist does.

## What the numbers mean

| Number          | Counts                                                                            |
| --------------- | --------------------------------------------------------------------------------- |
| Enrolled        | Enrollments made in the period, also those removed since.                         |
| Completed       | Enrollments completed in the period, also those removed since.                    |
| Completion rate | Of the enrollments that stand now, how many are completed. It has no period.      |
| Active learners | People who learned in the last 7 days when 7 days is chosen, else in the last 30. |

An enrollment stands when it is not removed, its course is published and its person is not
deactivated. The list of courses also has drafts, with the enrollments they keep, so its rows can add
up to more than the completion rate counts.

- **Days:** a day is the 24 hours before the moment the page was read, not a calendar day, so time
  zones do not move the numbers. The page and the file say at what time a day ends, in UTC. Two files
  made at different times cut the days at different times, so their days can differ.
- **The period before:** "up 12% on the 30 days before" compares with the period of the same length
  just before.
- **Moving teams:** a person counts in the team they are in now, for past days too.
- **Teams:** a team's numbers include the teams below it. Someone in two teams counts in both, so the
  rows can add up to more than the total.
- **Fresh numbers:** the figures can be up to a minute old.

## Export

**Export** saves the chosen team and period as a CSV file, with every course and every team at that
level, not only the ones on the page. The first column says what a row counts: the period, the
period before, now, by team, by course or by day. The teams are
those at the top, or those right under the chosen one.

Names that a spreadsheet would run as a formula (they start with `=`, `+`, `-` or `@`) are saved as
text, with a `'` in front. If any part cannot be read, or there are more than 10,000 teams or
courses, no file is made and the page says so.

## API

| Route                                     | Gives                                              |
| ----------------------------------------- | -------------------------------------------------- |
| `GET /progress/summary?days=30&unit=<id>` | The figures, each day, and the period before       |
| `GET /progress/units?parentId=<id>&q=`    | Teams, with enrollments and how many are completed |
| `GET /progress/courses?unit=<id>`         | Courses, with learners and how many have completed |

Someone with `progress.read` over some teams only gets the courses the people in those teams have,
and counts of those people alone. The lists of the learners of a course and of a learning path give an
email only for someone without a name, so that two invited people can be told apart. See
[the API document](api-document.md) for every field.

To try the page with data in it, load the [sample data](sample-data.md).

## A learner's own numbers

`GET /me/progress/summary` gives the signed-in person what their own courses add up to. It takes no
person's id, so nobody can ask for someone else's. It covers the courses their list shows: those they
can open, and those they completed that are unpublished now. An enrollment taken away does not count.
Their Analytics page shows these figures.

| Field              | What it holds                                                                    |
| ------------------ | -------------------------------------------------------------------------------- |
| `courses`          | How many are not started, in progress and completed, and the total.              |
| `timeSpentSeconds` | Time in videos and packages. A link or a tool records no time.                   |
| `months`           | Courses completed in each of the last six months, this one last. Months are UTC. |
| `recent`           | The four courses they were in last, with how far they are.                       |

Scores are not in it yet.
