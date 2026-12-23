# Learner themes

A theme is a whole look for the learner app, not only its colors. It brings its own components, so
two themes can place the same things in different ways. Everything lives in
`apps/web/app/(learner)`.

| Part                    | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `layout.tsx`            | Draws the theme's frame once, around every page.                     |
| `page.tsx`              | Loads the data and hands it to the theme. Knows nothing about looks. |
| `_guard/`               | Checks who is asking. Every page goes through `learnerPage`.         |
| `_course/`, `_player/`  | The course player: video, links, packages and progress. Shared.      |
| `_home/`                | What Home holds: the person, the coach and the skills.               |
| `_learning/`            | What the other screens hold: skills, courses, scores and connectors. |
| `_themes/types.ts`      | What every theme must provide: the frame and each screen.            |
| `_themes/navigation.ts` | The menu items, the same in every theme.                             |
| `_themes/studio/`       | The first theme: dark glass, with the coach beside the skills.       |

## Add a theme

1. Make a folder next to `studio` with your own version of everything in `types.ts`. Leave one out and
   the type check fails.
2. List the theme in `THEMES` in `_themes/index.ts`. The first one is the default.
3. Put its pictures in its own folder and import them, so browsers can keep them. Give the one behind
   the pages as `picture`: it loads first. Use only pictures the project may publish.
4. Run `pnpm --filter @open-lms/web test`. The theme tests run on every theme in the list.

The frame gets no person while nobody is signed in. It then draws no menu and no account.

The course player is shared, so a theme does not draw it. It gives the player a `Panel` to sit in,
and colors it by laying its own tokens over Maker's: see `studio/maker-colors.tsx`.

A course made of modules opens on the theme's `Course` screen: its modules, its items and how far the
person is. Each item opens on a page of its own, `/courses/<course>/items/<item>`, with the shared
player, Previous and Next, and the list of the course. A course of one item, and every course that
was never divided, opens straight in the player and has no list.

A frame with something fixed at the bottom, such as Studio's tab bar, sets the css variable
`--covered-bottom` to its height, so a video or a package fits above it.

It has to work without a coach and without skills, and on a phone, a phone on its side, a tablet and
a desktop.

While a page loads, its `loading.tsx` shows the theme's `Loading` with the shape of that page. Build
each shape from the page's own classes and parts, so nothing moves once the page is there, and put
nothing in it that takes the focus. `LOADING_SCREENS` in `types.ts` lists the shapes; pages with the
same layout share one.

## Use a theme

Set `LEARNER_THEME` to its id, for example `LEARNER_THEME=studio`. An unknown id gets the default.

## Name the install

Set `LMS_NAME` to show your organisation's name beside the menu, in the footer and in the browser
tab. AI assistants get it for the connector, with "LMS" after it: `Acme` becomes "Acme LMS"
([MCP server](architecture/mcp-server.md)). A connector that was added before the name changed can keep its old name until it is added again.

Set `LMS_LOGO` to show a logo beside the menu in place of the name. Give the https address of a
picture that reads well on dark glass, such as a white logo on a clear background, or a path on this
site, such as `/logo.png`. The name is still read out by screen readers. Any other address, such as
`http://` or `//example.com/logo.png`, is ignored and the name is shown.

Set `LMS_LOGO_ON_LIGHT` to the same logo in dark colors. It shows on the admin's sign-in, sign-up and
setup pages, which are light. Without it those pages write the name out.

Keycloak draws the password page itself, and the pages for a one-time code or a new password. They
have the same photo and heading as the admin's sign-in. To show the logo there too, open the `lms` realm's settings
in its admin console and set **HTML Display name** to `<img src="https://…" alt="Your name">`.

Set `LMS_SIGN_IN_TITLE` for your own heading on the sign-in page, and `LMS_SIGN_IN_TEXT` for the line
under it. Admins and learners see the same words then. They are plain text: tags show as they are
written. With one of them empty, that one keeps the usual words.

Give Keycloak the same two settings, for the pages it draws. Docker Compose does. On any other
install set them on the Keycloak service that runs our image, and restart it: the words are applied
at every start. To go back, set them to empty and restart, don't only remove them. A heading that
an administrator wrote in Keycloak, under **Realm settings > Localization**, is left alone.

The home always shows a coach. Set `LMS_COACH_URL` to connect it: "Talk to your coach" then opens that
https address beside the page, and every other page has "Ask your coach". Without an https address the
home says that the coach is not connected yet, and the other pages leave it out. `LMS_COACH_NAME` is
its name and `LMS_COACH_IMAGE` the https address of its picture; without a picture the first letter of
the name shows. The coach is the same for everyone.

An admin of an organisation can set its own coach on **Admin > Settings > AI coach**: on or off, name,
link and picture. What they leave empty comes from the settings above. The coach is
hidden when **Show the coach to learners** is off, and while the API can't say whether it is on. The link
must start with `https://` and can't be a page of this LMS.
Every change is in the audit log, by the name of the field and not its value.

Docker Compose passes these and `LEARNER_THEME` from `.env`. The Helm chart takes them as
`learner.name`, `learner.logo`, `learner.logoOnLight`, `learner.signInTitle`, `learner.signInText`, `learner.coach.url`, `.name` and `.image`, and `learner.theme`.

## Change the brand

An IT admin changes how the organisation looks on **Admin > Brand**, then presses **Publish**. People
see it from the next page they open. Every change is in the audit log.

| Choice             | In the admin                           | On the learner screens              |
| ------------------ | -------------------------------------- | ----------------------------------- |
| Main color         | The menu, headings and buttons         | The tint of the glass               |
| Accent color       | Small labels, and the tint of the page | The filled buttons                  |
| Logo               | In the menu                            | In the menu, in place of `LMS_LOGO` |
| Background picture | Not shown                              | Behind every screen                 |

A color that is too pale for its place is darkened there, so any two colors make pages that read well.
The learner screens stay dark glass over the picture, because they are drawn for it.

A logo or picture can be an SVG, PNG, JPG or WebP. The browser makes it smaller before it is sent,
which also drops what a photo carries unseen, such as where it was taken. An SVG is drawn in the
browser and only the drawing is sent, so no script in it is ever kept. Each picture is kept in the
database, at most 600 KB, so it is part of the backup. Signed-in people of that organisation can load
it, nobody else. The theme lays a darker veil and darker glass over the background, because it may be
any color, even white.

The sign-in page keeps the standard look: nobody is signed in yet, so the organisation is not known.

A theme gives the address of its own picture as `picture`, and draws the organisation's when its frame
gets a `background`. The colors come as `look`; `learnerStyle` turns it into the CSS variables
`--solid`, `--on-solid`, `--tint` and `--font`.

## Add a screen

Add the screen to `LearnerTheme` in `types.ts`. The type check then names every theme that still
needs it. Export the page with `learnerPage`, or the guard's test fails. Put a `loading.tsx` right beside the
page: `export default loadingOf('<shape>')`. A page with other pages under it goes in a folder of its
own, such as `courses/(list)`, or its shape would also show for those.

## See it with sample data

The person, Home's skills, their courses, the course player, Analytics, Upskill and Settings are real.
Home shows the level of each skill in the person's profile, and a dot when their job role sets a
target. While there are no skills, it shows the person's courses as cards in their place: started
ones first, finished ones last, from the first page that has a course to show. Its coach comes from
the settings above. As many cards show as fit the window, and arrows turn to the rest: see
`studio/card-grid.ts`.

Analytics adds up what the API recorded for the person's courses, and shows the level and target of
each skill. Upskill opens one of those skills, or what one course holds. Practice scores and what
helps with a skill are not connected yet. Those places say so, or stay off Home.

Time spent is what videos and packages report. A link records none, so a person with links only sees
a dash.

In development, set `LMS_SAMPLE_LEARNER=true` to see an invented learner on every screen, with no API
running. Production ignores it. The browser tests never turn it on, so the sample screens are only
covered by the unit tests.

To connect more real data, change `_home/load.ts` and `_learning/load.ts`: turn what the API answers
into the shapes in the two `model.ts` files. The API has no pictures or due dates for a course yet, no
scores, and no link from a skill to a course.
