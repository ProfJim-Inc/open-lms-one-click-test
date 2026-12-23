# The library

The library holds content you want to use in more than one course. You add an item once, then pick
it from the library each time you build a course. Admins and authors can use it.

Open **Admin > Courses** and choose the **Library** tab.

## Add an item

1. Choose **Add to library**.
2. Choose the type, and give the link and a title. A description is optional.
3. Choose **Add to library** in the popup. The new item comes first in the list.

| Type     | What to give                                           | Can be part of a course now |
| -------- | ------------------------------------------------------ | --------------------------- |
| Web page | The address of the page or PDF                         | Yes                         |
| Video    | The address of the video file, and how long it is      | Yes                         |
| Coach    | The address of the coach's server, and its ID there    | Not yet                     |
| Roleplay | The address of the roleplay's server, and its ID there | Not yet                     |

A video can go in without its length. A course with that video can't be published until you add
the length in the course.

SCORM and cmi5 packages are not in the library. You upload them to the course that uses them.

## Use an item in a course

1. In the course's content, choose **Add item**. The popup opens on **From library**.
2. Search for the item and choose **Add**. The popup stays open, so you can add more.
3. Choose **Done**, then save the course.

If an item was archived after you picked it, the save is refused and names it. Take the item out of
the course and save again.

The popup shows only what learners can open inside a course, so coaches and roleplays are not in
it yet.

## What happens when an item changes

The course gets its own copy. A later change in the library does not change a course that people
are taking. The same goes the other way: a change you make in the course stays in that course.

## Change or archive an item

The Library page can't do this yet, but the API can. Both need the `courses.manage` permission.

- `PATCH /library-items/{id}` changes an item.
- `POST /library-items/{id}/archive` puts it away. It is no longer offered, and courses that have
  it keep it. `POST /library-items/{id}/restore` brings it back.

The audit log records each item that is added, changed, archived or restored.
