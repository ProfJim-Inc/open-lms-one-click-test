# @open-lms/maker-ui

Generic React + MUI 7 UI in the Maker design system: theme, tokens, icons, motion, hooks, and core components (actions, inputs, navigation, selects, pickers, overlays, data, layout and the app shell). Any app in the open-lms workspace can use it. Token reference: [TOKENS.md](./TOKENS.md).

## Install

Add the workspace package and its peers to the app:

```json
{
  "dependencies": {
    "@open-lms/maker-ui": "workspace:*",
    "@emotion/react": "^11.14.0",
    "@emotion/styled": "^11.14.1",
    "@mui/material": "^7.3.5",
    "react": "19.2.3",
    "react-dom": "19.2.3"
  }
}
```

The package ships TypeScript source (no build step). Its runtime dependencies are `recharts` (pinned at 2.15.4) for the chart cards and `@fontsource-variable/inter` (SIL OFL 1.1) for the default font. In Next.js, list it in `transpilePackages`.

### Next.js (App Router)

```js
// next.config.mjs
export default { transpilePackages: ['@open-lms/maker-ui'] };
```

```tsx
// app/layout.tsx
import '@open-lms/maker-ui/font';
```

```tsx
// app/providers.tsx ('use client')
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { MakerProvider } from '@open-lms/maker-ui';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AppRouterCacheProvider>
      <MakerProvider>{children}</MakerProvider>
    </AppRouterCacheProvider>
  );
}
```

`AppRouterCacheProvider` (from `@mui/material-nextjs`) makes the Emotion styles server-render correctly; it is the app's dependency, not the package's.

## Provider

Wrap the app once in `MakerProvider` (Maker theme, `CssBaseline`, paper page background) and import `@open-lms/maker-ui/font` once at the app entry. The font entry self-hosts [Inter](https://rsms.me/inter/) from npm (`@fontsource-variable/inter`, no CDN, works offline) as the family `"Inter Variable"`, which leads the theme's font stack; system fonts are only the fallback. It is a separate entry so the main entry never imports CSS.

```tsx
import '@open-lms/maker-ui/font';
import { MakerProvider } from '@open-lms/maker-ui';

export function Providers({ children }: { children: React.ReactNode }) {
  return <MakerProvider>{children}</MakerProvider>;
}
```

- `baseUrl` (optional, no default): where the app serves its own `InterVariable.woff2`, declared as `"Inter"`, second in the stack. Only needed to self-serve the file instead of using the font entry. For another family (a licensed font), serve its file and pass that family to `makerFontFaces(baseUrl, family)` and to the theme's font stack.
- `theme` (optional): a theme from `createMakerTheme(overrides)`, for app-level tweaks.

Components read tokens from the theme, never literals:

```ts
const Card = styled('div')(({ theme }) => ({
  background: theme.maker.surface.card,
  borderRadius: theme.maker.corner.container,
  boxShadow: theme.maker.shadows.soft,
  padding: theme.spacing(4), // 16px
}));
```

Typography variants cover every Maker role (`<Typography variant="pageTitle">`, `eyebrow`, `fieldHelper` …), the Maker aliases (`display1`, `heading1`, `bodyM` …) and the standard MUI variants mapped onto Maker roles.

`useReducedMotion()` returns `true` while the user asks for reduced motion; every loop and transition must honour it.

## Using it in an app

Import from the root or a subpath (`/theme`, `/components`, `/icons`, `/motion`, `/hooks`, `/examples`):

```tsx
import { AppShell, Button, PageHeader, Table } from '@open-lms/maker-ui';
import { CloseIcon, SearchIcon } from '@open-lms/maker-ui/icons';
```

### Theme overrides

Adjust one app's MUI options without forking the package. Overrides are deep-merged into the Maker options before MUI builds the theme, so they reach MUI elements the app uses directly (`Typography`, `Link`, MUI component defaults). Package components read `theme.maker` from the Maker tokens, so change those in the package, not per app.

```tsx
import { createMakerTheme, MakerProvider } from '@open-lms/maker-ui';

const theme = createMakerTheme({
  components: { MuiLink: { defaultProps: { underline: 'hover' } } },
});
<MakerProvider theme={theme}>{children}</MakerProvider>;
```

How a token reaches a component (the seven theme layers and the token tiers) is in [TOKENS.md → How the theme is built](./TOKENS.md#how-the-theme-is-built).

### Icons

One component per icon (`CloseIcon`, `SearchIcon` …), decorative and drawn in `currentColor`; `MakerIcon name="…"` only for a glyph that comes from data, and `createIcon` for app-only icons. See [src/icons/Icons.md](src/icons/Icons.md); the playground shows them all under Foundations → Icons.

### Translations

The package has no locale files; the app passes its own strings, and English is the fallback.

- `labels` (a partial object, merged over the English defaults such as `defaultTableLabels`): Table, ChartFrame (and the chart cards), Pagination, CompactPager, Breadcrumbs, DateRangePicker, ColorPicker, AppShell.
- Single label props on the rest, for example SearchField `clearLabel`, Dialog and Drawer `closeLabel`, ConfirmDialog `cancelLabel`, Toast `dismissLabel`, FileDrop `buttonLabel`, SearchSelect `searchLabel`.

## Placement rule

A component belongs here only if another screen or app could use it unchanged. Business pieces (prompt editor, folder tree, version history, theme editor, analytics cards, transcript drawer, login layout) stay in the app. No data fetching, no routes, no product terms. Lint blocks imports from `@open-lms/contracts` and the apps, and hex/rgb colour literals outside `src/theme/`.

### Adding a component

When an app needs a generic component the package lacks, add it here, not in the app:

1. Create `src/components/<group>/<Name>/` with `<Name>.tsx`, `<Name>.styles.ts`, `<Name>.types.ts`, `<Name>.examples.tsx`, `index.ts` and `__tests__/<Name>.test.tsx`; keep logic in a pure model or hook next to it.
2. Write `<Name>.md` starting with `<!-- index: one-line summary -->`, then props, states, do and don't.
3. Export it from the group's `index.ts`.
4. Run `pnpm --filter @open-lms/maker-ui docs:index` to add its README row; `lint` fails while the index is stale.
5. Read every value from `theme`; a value Maker lacks goes in `src/theme/tokens/additive/<category>.ts` with a row in [TOKENS.md](./TOKENS.md#additive-tokens).

The playground and the public-surface snapshot pick it up; update the snapshot (`vitest -u`) only for intended export changes.

## Layout

```
src/
  theme/       tokens/ (maker-tokens.json verbatim, index.ts, additive/<category>.ts), palette.ts,
               typography.ts, layout.ts, makerField.ts, augmentation.ts,
               createMakerTheme.ts, fonts.ts, MakerProvider.tsx
  hooks/       useReducedMotion
  components/  actions/, inputs/, navigation/, selects/, pickers/, overlays/, data/, layout/, shell/ (<Name>/ folders; selects/shared/ holds the trigger, popover, listbox and list model), internal/ (shared pieces)
  icons/       glyphs/<Name>Icon.tsx (one component per icon), createIcon, MakerIcon, Icons.examples.tsx
  motion/      motion.tokens.ts, Skeleton/ (+ SkeletonGroup, SkeletonPresets), Reveal/ (+ RevealGroup),
               CountUp/, shared/ (MotionPreference, visuallyHidden)
  examples/    MakerExampleSet types, ExamplePreviewProvider
  components/  <Group>/<Name>/   (next PRs)
  index.ts
```

Each component folder has the same shape:

```
<Name>.tsx · <Name>.styles.ts · <Name>.types.ts · <Name>.md · <Name>.examples.tsx · index.ts · __tests__/<Name>.test.tsx
```

Tests live in `__tests__/` next to the code they prove.

## Exports

| Path                            | Contents                                                                                                                                                                                      |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@open-lms/maker-ui`            | everything below                                                                                                                                                                              |
| `@open-lms/maker-ui/theme`      | `createMakerTheme`, `MakerProvider`, `makerTokens`, `makerAdditiveTokens`, `makerFontFaces`, `typeStyle`, token types                                                                         |
| `@open-lms/maker-ui/hooks`      | `useReducedMotion`, `REDUCED_MOTION_QUERY`                                                                                                                                                    |
| `@open-lms/maker-ui/components` | Actions, Inputs, Navigation, Selects, Pickers, Overlays, Data, Layout and Shell components, `useShellLayout`, their props types and `MakerExampleSet`s (`buttonExamples` …)                   |
| `@open-lms/maker-ui/motion`     | `Skeleton`, `SkeletonGroup`, `SkeletonPresets`, `Reveal`, `RevealGroup`, `CountUp`, `MotionPreference`, `useMotionReduced`, `motionDurations`, `motionEasings`, `motionStagger`, `motionRise` |
| `@open-lms/maker-ui/icons`      | one component per icon (`CloseIcon`, `SearchIcon` …), `MakerIcon` for a glyph chosen at runtime, `ICON_NAMES`, `createIcon`, icon types; see [Icons.md](src/icons/Icons.md)                   |
| `@open-lms/maker-ui/examples`   | `MakerExampleSet` types, `ExamplePreviewProvider`, `useExamplePreview`                                                                                                                        |
| `@open-lms/maker-ui/font`       | side effect only: loads the bundled Inter Variable font faces                                                                                                                                 |

## Component index

### Actions, inputs, navigation, selects, pickers, overlays, data, layout and shell

Each component has a `<Name>.md` (props, states, do and don't) and a `<name>Examples` set for the design-system page.

<!-- component-index:start -->

| Group      | Component                                                                             | Notes                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Actions    | [Button](src/components/actions/Button/Button.md)                                     | primary, secondary, tertiary, danger; sm/md/lg; loading never narrower                                    |
| Actions    | [CopyButton](src/components/actions/CopyButton/CopyButton.md)                         | clipboard copy with an in-place "Copied"                                                                  |
| Actions    | [IconButton](src/components/actions/IconButton/IconButton.md)                         | required `aria-label`; ghost + Button weights                                                             |
| Actions    | [Spinner](src/components/actions/Spinner/Spinner.md)                                  | `currentColor`; `role="status"` with a label; static on reduced motion                                    |
| Inputs     | [Checkbox](src/components/inputs/Checkbox/Checkbox.md)                                | indeterminate                                                                                             |
| Inputs     | [ChipInput](src/components/inputs/ChipInput/ChipInput.md)                             | Enter/comma, validate, duplicate guard                                                                    |
| Inputs     | [CodeInput](src/components/inputs/CodeInput/CodeInput.md)                             | N boxes; type, paste, arrows, Backspace; error and locked                                                 |
| Inputs     | [FileDrop](src/components/inputs/FileDrop/FileDrop.md)                                | drop zone + Upload; accept and size checks                                                                |
| Inputs     | [RadioGroup](src/components/inputs/RadioGroup/RadioGroup.md)                          | roving focus, arrows                                                                                      |
| Inputs     | [SearchField](src/components/inputs/SearchField/SearchField.md)                       | clear button, Escape, Enter, debounce, stable caret                                                       |
| Inputs     | [Switch](src/components/inputs/Switch/Switch.md)                                      | `role="switch"`                                                                                           |
| Inputs     | [TextArea](src/components/inputs/TextArea/TextArea.md)                                | label, hint, error, counter; multi-line                                                                   |
| Inputs     | [TextField](src/components/inputs/TextField/TextField.md)                             | label, hint, error, counter, affixes                                                                      |
| Inputs     | [ToggleGroup](src/components/inputs/ToggleGroup/ToggleGroup.md)                       | a few choices side by side, one always chosen; `aria-pressed`; wraps when narrow                          |
| Navigation | [Breadcrumbs](src/components/navigation/Breadcrumbs/Breadcrumbs.md)                   | links or buttons, `aria-current`, "…" collapse over 4, truncation                                         |
| Navigation | [CompactPager](src/components/navigation/CompactPager/CompactPager.md)                | first/prev/next/last, "3 / 12", `jumpSlot`                                                                |
| Navigation | [FolderCard](src/components/navigation/FolderCard/FolderCard.md)                      | compact folder tile with an independent actions slot; responsive FolderGrid list                          |
| Navigation | [Pagination](src/components/navigation/Pagination/Pagination.md)                      | range text, rows per page (10/25/50, `pageSizeSlot`), unknown total                                       |
| Navigation | [SegmentedTabs](src/components/navigation/SegmentedTabs/SegmentedTabs.md)             | pill tabs with counts; roving focus, Home/End; scroll arrows when narrow                                  |
| Selects    | [RemoteSearchSelect](src/components/selects/RemoteSearchSelect/RemoteSearchSelect.md) | injected `loadPage`; debounce, abort, skeleton, empty, error + retry, paged footer                        |
| Selects    | [SearchSelect](src/components/selects/SearchSelect/SearchSelect.md)                   | local filter; search field on top, result count                                                           |
| Selects    | [Select](src/components/selects/Select/Select.md)                                     | short lists; select-only combobox, typeahead, never native                                                |
| Pickers    | [ColorPicker](src/components/pickers/ColorPicker/ColorPicker.md)                      | shade area + hue sliders, hex field, swatch radiogroups, recent, WCAG ratio + AA lozenge                  |
| Pickers    | [DateRangePicker](src/components/pickers/DateRangePicker/DateRangePicker.md)          | presets + month grid; ARIA grid keys; min/max/disabled; Intl; week start                                  |
| Overlays   | [ConfirmDialog](src/components/overlays/ConfirmDialog/ConfirmDialog.md)               | alertdialog; danger tone starts on Cancel; loading confirm                                                |
| Overlays   | [Dialog](src/components/overlays/Dialog/Dialog.md)                                    | sm/md/lg; trap, Escape, scrim, scroll lock, `busy`; full screen or a sheet on phones                      |
| Overlays   | [Drawer](src/components/overlays/Drawer/Drawer.md)                                    | right/left, width token; modal or non-modal                                                               |
| Overlays   | [Menu](src/components/overlays/Menu/Menu.md)                                          | menu button; roving focus, typeahead, danger and disabled items                                           |
| Overlays   | [Toast](src/components/overlays/Toast/Toast.md)                                       | `ToastProvider` + `useToast()`; polite/assertive, pause, cap                                              |
| Overlays   | [Tooltip](src/components/overlays/Tooltip/Tooltip.md)                                 | hover delay, focus, Escape, `aria-describedby`, hoverable bubble                                          |
| Data       | [Avatar](src/components/data/Avatar/Avatar.md)                                        | a person's initials in a circle; decoration beside their name                                             |
| Data       | [BarChartCard](src/components/data/BarChartCard/BarChartCard.md)                      | Recharts bars; highlighted x, grouped or stacked; static under reduced motion                             |
| Data       | [ChartFrame](src/components/data/ChartFrame/ChartFrame.md)                            | chart card: title, legend, empty, loading, "Show data" table view                                         |
| Data       | [EmptyState](src/components/data/EmptyState/EmptyState.md)                            | icon tile, title, one body line, action slot                                                              |
| Data       | [InlineCode](src/components/data/InlineCode/InlineCode.md)                            | an identifier such as a prompt key, in monospace secondary text                                           |
| Data       | [LineChartCard](src/components/data/LineChartCard/LineChartCard.md)                   | Recharts line; Maker palette and tooltip; static under reduced motion                                     |
| Data       | [Lozenge](src/components/data/Lozenge/Lozenge.md)                                     | status pill (also the badge); additive lozenge tones, dot or icon                                         |
| Data       | [Meter](src/components/data/Meter/Meter.md)                                           | a thin bar for a share, beside the words that say it                                                      |
| Data       | [Notice](src/components/data/Notice/Notice.md)                                        | an inline tinted message with a leading bar, inside a page, card or drawer                                |
| Data       | [RowList](src/components/data/RowList/RowList.md)                                     | titled rows: tinted tile, caption, meter, badge, value; links or buttons                                  |
| Data       | [StatCard](src/components/data/StatCard/StatCard.md)                                  | CountUp value, toned delta with a spoken sentence, sparkline slot, skeleton                               |
| Data       | [Table](src/components/data/Table/Table.md)                                           | typed columns; controlled sort (`aria-sort`) and selection; states; toolbar and footer slots              |
| Data       | [TruncatedText](src/components/data/TruncatedText/TruncatedText.md)                   | one-line ellipsis; `useTextOverflow` shows a tooltip only when the text is cut                            |
| Layout     | [IconTile](src/components/layout/IconTile/IconTile.md)                                | Maker's 32px teal-wash square behind a card icon                                                          |
| Layout     | [MediaBand](src/components/layout/MediaBand/MediaBand.md)                             | decorative image or looping clip band for the top of a card; drops dead media                             |
| Layout     | [MediaCard](src/components/layout/MediaCard/MediaCard.md)                             | picture, title, type and state, a note and a progress bar on a Maker card; link or button                 |
| Layout     | [PageGrid](src/components/layout/PageGrid/PageGrid.md)                                | page stack, 4→2 stat row, wide/narrow split                                                               |
| Layout     | [PageHeader](src/components/layout/PageHeader/PageHeader.md)                          | breadcrumbs, h1, description, actions, tabs; wraps on phone                                               |
| Layout     | [PanelCard](src/components/layout/PanelCard/PanelCard.md)                             | flat panel in a spacing wrapper; fills its grid cell                                                      |
| Layout     | [SectionCard](src/components/layout/SectionCard/SectionCard.md)                       | titled card region with actions; danger-zone tone                                                         |
| Shell      | [AppShell](src/components/shell/AppShell/AppShell.md)                                 | sidebar (full / icon rail / phone drawer), nav sections (rail flyout), topbar slots, skip link, landmarks |
| Shell      | [ShellAccount](src/components/shell/ShellAccount/ShellAccount.md)                     | avatar, name and role for the account slot; compact on phone                                              |

<!-- component-index:end -->

Shared, non-exported building blocks (field surface, field frame, focus ring, controllable state, roving focus, focus rescue, and the overlay hooks: layer stack, focus trap, return focus, scroll lock, Escape, outside click, presence) live in `src/components/internal/`.

### Motion

| Component                                      | Use                                                                                                                                                                                             | Docs                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `Skeleton`, `SkeletonGroup`, `SkeletonPresets` | loading placeholders; one synced shimmer per page; shown at once on first mount, 300ms delay on reloads; the content replaces the skeleton and fades in place (no overlap, no gap, no movement) | [Skeleton.md](src/motion/Skeleton/Skeleton.md)                |
| `Reveal`, `RevealGroup`                        | fade and 10px rise on mount, staggered 50ms, capped at 4 steps                                                                                                                                  | [Reveal.md](src/motion/Reveal/Reveal.md)                      |
| `Splash`                                       | the boot loader (a brand mark, passed as a prop, draws inside slow rings), shown after a 200ms delay while a whole page waits on the server                                                     | [Splash.md](src/motion/Splash/Splash.md)                      |
| `RouteProgress`, `useDelayedPresence`          | 4px teal top bar while a page change waits (shows after 150ms, fades out)                                                                                                                       | [RouteProgress.md](src/motion/RouteProgress/RouteProgress.md) |
| `CountUp`                                      | easeOutCubic count to a value, Intl formatting, final value for assistive tech                                                                                                                  | [CountUp.md](src/motion/CountUp/CountUp.md)                   |

Motion tokens (`motion.tokens.ts`): durations `instant` 0, `quick` 150, `standard` 250, `emphasised` 520, `shimmer` 2800 (a soft sheen that drifts across, then rests); easings `standard`, `emphasised`, `decelerate`, `shimmer` (sine in-out); `motionStagger` 50; `motionRise` 10. All motion goes static under reduced motion, from the OS or a `<MotionPreference reducedMotion>` subtree.

## Examples and playground

Every component folder has `<Name>.examples.tsx` exporting a `MakerExampleSet` (`group`, `component`, `examples: [{ title, render }]`). `render` is used as a component, so it may call hooks. Examples with a loading state read `useExamplePreview().loading`.

The dev-only playground renders every example set found by `import.meta.glob('../../src/**/*.examples.tsx')`, grouped by `group` in a left nav (Foundations, Motion, Actions, Inputs …), each example in a titled card, inside `MakerProvider`. Its toolbar has **Reduced motion** (forces `MotionPreference`) and **Simulate loading** (drives `useExamplePreview`).

```bash
pnpm --filter @open-lms/maker-ui playground        # http://localhost:6106
pnpm --filter @open-lms/maker-ui playground:build  # static build to playground/dist
```

The playground lives in `playground/` (Vite 7, JSX via esbuild). It is not exported, not in `tsconfig.build.json`, and not in the package `files`. It imports the font entry, so it renders in Inter.

## Scripts

```bash
pnpm --filter @open-lms/maker-ui test           # vitest (jsdom)
pnpm --filter @open-lms/maker-ui test:coverage  # v8, 90% line floor
pnpm --filter @open-lms/maker-ui typecheck
pnpm --filter @open-lms/maker-ui lint           # complexity 10, 200 lines/file, 40 lines/function, 5 params; README index check
pnpm --filter @open-lms/maker-ui test:e2e       # Playwright on the playground (1440 and 375), axe included
pnpm --filter @open-lms/maker-ui test:e2e:ui    # the same suite in Playwright's UI mode
pnpm --filter @open-lms/maker-ui docs:index     # regenerate the README component index
pnpm --filter @open-lms/maker-ui playground     # dev playground on :6106
```
