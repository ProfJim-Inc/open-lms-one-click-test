<!-- index: sidebar (full / icon rail / phone drawer), nav sections (rail flyout), topbar slots, skip link, landmarks -->

# AppShell

Maker app frame (v14 rail + phone bar): skip link, teal sidebar, topbar and `main`. Router-agnostic: nav items take an `href` and render through `linkComponent`.

```tsx
import { AppShell, ShellAccount } from '@open-lms/maker-ui';

<AppShell
  nav={[
    {
      key: 'main',
      label: 'Workspace',
      items: [{ key: 'overview', label: 'Overview', href: '/overview', icon: <HomeIcon /> }],
    },
  ]}
  activeKey="overview"
  linkComponent={NextLink}
  brand={<Lockup />}
  title="Riverside Learning"
  search={<SearchField aria-label="Search" />}
  actions={<Button size="sm">Invite</Button>}
  account={<ShellAccount name="Sam Adeyemi" role="Admin" />}
>
  {page}
</AppShell>;
```

## Props

Extends `HTMLAttributes<HTMLDivElement>` (without `title`).

| Prop            | Type                                    | Default      | Notes                                                                                                                                        |
| --------------- | --------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `nav`           | `readonly ShellNavGroup[]`              | required     | `{ key, label?, items }`; item: `key, label, href, icon, count?, countLabel?, dot?, onClick?` (`dot`: a gold review dot, spoken as its text) |
| `activeKey`     | `string`                                | —            | that item gets `aria-current="page"`                                                                                                         |
| `linkComponent` | `ElementType`                           | `'a'`        | a router Link                                                                                                                                |
| `brand`         | `ReactNode`                             | —            | lockup slot: sidebar top, phone bar, drawer head                                                                                             |
| `title`         | `ReactNode`                             | —            | topbar title area                                                                                                                            |
| `phoneTitle`    | `ReactNode`                             | —            | where the person is, in the phone bar in place of `title`                                                                                    |
| `drawerAccount` | `ReactNode`                             | —            | the person and sign out: the phone drawer's foot, or beside its close button on a short screen                                               |
| `search`        | `ReactNode`                             | —            | topbar search slot; under the bar on phone                                                                                                   |
| `actions`       | `ReactNode`                             | —            | topbar actions slot; under the bar on phone                                                                                                  |
| `account`       | `ReactNode`                             | —            | account slot, usually `ShellAccount`                                                                                                         |
| `navMode`       | `'auto' \| 'full' \| 'rail' \| 'phone'` | `'auto'`     | auto: phone below 760px or under 500px tall, rail below 1400px, full from 1400px                                                             |
| `mainId`        | `string`                                | `maker-main` | skip-link target                                                                                                                             |
| `height`        | CSS height                              | `100dvh`     | the height the sticky sidebar fills; numbers are px; set it inside a frame                                                                   |
| `labels`        | `Partial<AppShellLabels>`               | English      | `nav`, `skip`, `openMenu`, `closeMenu`, `menu`                                                                                               |

`useShellLayout()` returns the nearest shell's layout (`full`, `rail`, `phone`) so slots can adapt.

## Behaviour

- **Landmarks:** `header` (banner), `nav` named "Primary", `main` (`tabIndex=-1`). The desktop topbar is left out when no slot is set.
- **Skip link:** the first tab stop; visually hidden until focused; moves focus to `main`, which then shows the focus ring.
- **Full** (≥1400px): 256px teal panel in a 16px frame; group eyebrows; row items; count pill on the right.
- **Rail** (760–1399px): v14 90px rail; tile over a 12px label; groups split by a rule (names stay for screen readers); count badge on the tile.
- **Phone** (narrower than 760px, or shorter than 500px, such as a phone on its side): sticky teal bar (menu button, brand, title, compact account); search and actions in a row below; the nav opens as a modal drawer from the left. Focus moves to the current page link; Tab stays inside; Escape, the scrim, the close button and following a link close it and return focus to the menu button. Page scroll locks while open. It is a layer on the shared overlay stack, so a menu opened inside it closes first on Escape.
- `countLabel` is spoken instead of the bare number ("Sessions, 6 to review"); counts over 99 show "99+".
- **`ground="wash"`:** the final admin flow's page: soft teal and gold light on cream, at the top of the page, in the theme's own colors.
- **`ground`** otherwise: the URL of the Maker ground image (the DS `assets/pattern-walkthrough.jpg`, served by the app). The page gets the DS `.cs-ground-pattern`: the image repeated down the page over cream, with a mirrored copy masked in so the repeats don't show a seam. Without it the page is plain cream.
- **Short screens** (under 500px tall and 560px or wider): the bar is 48px and scrolls away with the page; the drawer is 520px wide with two columns, filled downwards. Turning a phone keeps the same tree, so an open drawer, typed text and the scroll position stay.
- **Rail on a high window:** six places or more in a group spread over all the height between the brand and the account. Fewer stay together at the top.
- **Rail on a low window:** below 810px the rail closes up little by little, down to 540px, so eight places fit without scrolling and no gap opens at its foot. An item is never lower than 44px. A list that still does not fit scrolls inside the panel and starts at the current page's item. An arrow shows past each end that hides an item: in the gap outside the list, so it covers nothing and takes no room. A click moves the list 96px, smoothly unless the person asked for less motion. The arrows are for the pointer only; the keyboard scrolls by moving focus.
- **Page frame:** beside the rail or sidebar `main` is padded 48 / fluid gutter / 72, and its content stops growing at 1128px and stays in the middle. It gives `PageHeader` its large teal title and sets `--maker-page-gap` to 36px. Under the phone bar it has its own tighter frame, sets `--maker-page-gap` (the gap between a page's blocks), and is the `page` container (`@container page (max-width: ...)`), so a page's parts can ask for the width of their content.
- **`navMode="compact"`:** the phone bar on a narrow or short screen, the rail everywhere else (never the full sidebar).
- **Sections** (an entry with `items` instead of `href`; a page may add a `description`): a button with `aria-expanded`, marked while one of its pages is current.
  - **Rail:** a v14 flyout opens beside the rail. It shows the section name, a close button, and each page with its `description`. Focus moves to the current page, else the first; Escape or the close button returns focus to the button; a pointer outside or choosing a page closes it.
  - **Full sidebar and phone drawer:** the pages are listed under the row, open while one of them is current.
  - Entries without `items` render exactly as before.
- The drawer slide honours reduced motion.

## Account menu

`ShellAccount` is display-only. For a menu, make the account the custom trigger of `Menu` (it is a `span`, so it fits inside the button):

```tsx
<AppShell
  nav={nav}
  activeKey="overview"
  account={
    <Menu
      label="Account"
      header={{ title: 'Sam Adeyemi', caption: 'Admin · Riverside Learning' }}
      items={[
        { id: 'profile', label: 'Profile', onSelect: openProfile },
        { id: 'settings', label: 'Settings', onSelect: openSettings },
        { kind: 'divider', id: 'd1' },
        { id: 'sign-out', label: 'Sign out', danger: true, onSelect: signOut },
      ]}
      renderTrigger={(props) => (
        <ShellAccountButton type="button" {...props}>
          <ShellAccount name="Sam Adeyemi" role="Admin" />
        </ShellAccountButton>
      )}
    />
  }
>
  {page}
</AppShell>
```

The trigger's accessible name is the name and role; Escape or a choice returns focus to it. `ShellAccountButton` is the styled trigger (tertiary wash on the page, tile wash on the phone bar). `ShellLockup` fills the `brand` slot: the framed mark and product word, linking home.

## Don't

- Don't build a menu into `ShellAccount`; wrap it in a `Menu` trigger instead.
- Don't render two shells on one page: `mainId` must be unique.

## Examples

`appShellExamples`: Auto, Full sidebar, Icon rail, Phone bar and drawer, Account menu in the account slot.
