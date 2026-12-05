# Shelf — appearance system

Shelf is the selected direction. This note covers the part that did not exist in the first
exploration: a real **dark edition** and a **five-preset accent system**, both persisted per device.

Open the mockups with a preset directly:

- `shelf/list.html?theme=dark&accent=indigo`
- `shelf/list.html?theme=light&accent=plum`
- `shelf/discover.html?theme=dark&accent=ocean`
- `shelf/list.html?theme=dark&accent=indigo&panel=1` (opens the Appearance dialog)

The query parameters are a **mockup preview aid**, not a product feature. Changing a control clears
them and pins the choice to `localStorage`.

---

## 1. Behaviour

| Control | Values | Default | Persistence |
|---|---|---|---|
| Theme | Light, Dark, System | System | `localStorage["omnibus-theme"]` |
| Accent | Forest, Indigo, Plum, Clay, Ocean, Custom | Forest | `localStorage["omnibus-accent"]` |
| Custom colour | any hex, shade auto-corrected | `#c40069` | `localStorage["omnibus-accent-custom"]` |
| View | Grid, Compact | Grid | `localStorage["omnibus-view"]` |

- **System** follows `prefers-color-scheme` and updates live when the OS changes.
- An inline `<head>` script applies the stored theme and accent **before first paint**, so there is
  no flash of the wrong theme.
- Preferences are shared by every page on the same origin, so switching from My list to Discover
  keeps the choice.
- The Appearance dialog is a native `<dialog>`: focus is trapped, `Esc` closes, clicking the
  backdrop closes, and the trigger is restored on close.
- The accent changes **actions, active navigation, progress and focus**. Semantic status colours
  (reading amber, dropped red) never move with the accent.
- **Custom** opens a native colour input. The chosen hue is kept, but its lightness is shifted until
  it clears 4.5:1 against both the surface and the background; the dialog reports the resulting
  ratio. A very light pick therefore becomes a darker version of the same colour, and vice versa in
  dark mode.
- **Compact** is a per-device density choice, not a filter. It persists and applies to My list only.

---

## 2. Token contract

The mockup keeps the original variable names to avoid a second rename pass:

| Token | Job |
|---|---|
| `--forest` | accent: primary buttons, active nav, progress fill, focus ring, links |
| `--on-forest` | text/icon on the accent fill |
| `--forest-soft` | tinted accent surface: active nav background, preview pill |

State is expressed on the root element:

```html
<html data-theme="dark" data-accent="indigo">
```

`data-theme` is `light` or `dark`; `data-accent` is one of the five names plus `custom`. The base
surfaces, ink, muted and lines live under `:root` and `html[data-theme="dark"]`; accent blocks
override the three accent tokens. A custom accent is written as inline custom properties on the
root element, so it wins over the preset blocks without a sixth stylesheet rule.

When porting to `apps/web`, rename `--forest*` to `--accent*` once, in the token block only. The
rest of the stylesheet already reads the semantic name.

### Preset values

| Accent | Light | On accent | Soft tint | Dark | On accent | Soft tint |
|---|---|---|---|---|---|---|
| Forest | `#2c6448` | `#ffffff` | `#dbe8dd` | `#8fc7a8` | `#102016` | `#24352b` |
| Indigo | `#3d4f9f` | `#ffffff` | `#e2e5f7` | `#b3bdff` | `#141a33` | `#232a44` |
| Plum | `#7a2f63` | `#ffffff` | `#f0e0ea` | `#eaaed8` | `#2a1224` | `#35212f` |
| Clay | `#a2482e` | `#ffffff` | `#f5e2db` | `#f2ae95` | `#2a130d` | `#38241d` |
| Ocean | `#0f5e73` | `#ffffff` | `#d9ecf1` | `#8fd0e0` | `#08222a` | `#16333b` |

### Contrast (measured, not estimated)

| Accent | Accent on surface (light) | Accent on surface (dark) | Text on accent (light) | Text on accent (dark) |
|---|---|---|---|---|
| Forest | 6.68:1 | 8.23:1 | 6.95:1 | 8.79:1 |
| Indigo | 7.16:1 | 8.78:1 | 7.45:1 | 9.50:1 |
| Plum | 8.36:1 | 8.71:1 | 8.70:1 | 9.54:1 |
| Clay | 5.76:1 | 8.50:1 | 6.00:1 | 9.41:1 |
| Ocean | 7.03:1 | 9.26:1 | 7.32:1 | 9.64:1 |

Lowest pair in the system: **4.79:1** (Clay text on its own soft tint). Body ink is 13.50:1 light
and 15.37:1 dark; muted text is 5.69:1 on the light surface and 7.79:1 on the dark surface.

### Custom accent guard

A custom pick never ships an unreadable accent. The mockup:

1. converts the pick to HSL and keeps its hue, clamping saturation to 18–92% so neon picks stay
   usable;
2. walks lightness up (dark theme) or down (light theme) in 1% steps;
3. stops at the first value that clears **4.6:1** against both the surface and the page background,
   and whose better of black/white text also clears 4.6:1;
4. builds the soft tint by mixing the corrected accent into the surface at 16% → 3% until accent
   text on the tint clears 4.6:1;
5. shows the measured ratio in the dialog (`AA 5.6:1`).

A pick of `#fff59d` (pale yellow) becomes `#746905` in light mode at 5.4:1; a pick of `#7b2ff7`
(violet) becomes `#7b30f6` at 5.6:1. Hue is preserved, lightness is not.

---

## 3. Where the accent appears

| Element | Treatment |
|---|---|
| Primary button (`+ Add title`, `Search`) | accent fill, `--on-forest` text |
| Active sidebar link | `--forest-soft` fill, accent dot/icon |
| Status dot for **Watching** | accent |
| Progress bar | accent fill on `--surface-2` track |
| Focus ring | 2px accent, 3px offset |
| Selection | accent fill, on-accent text |
| Appearance trigger | small accent dot / half-circle |
| Appearance preview | accent pill, track and button |

Status dots for **Reading**, **Completed**, **On hold** and **Dropped** keep their semantic colours
in both themes. In dark mode the fixed amber is lifted to `#d9a45a` for contrast.

---

## 4. Density, mobile and type

**Type scale (minimum for information).**

| Element | Size |
|---|---|
| Card title | 15px (14px on mobile) |
| Metadata: year, country, source | 12px (11.5px on mobile) |
| Status select | 11.5px, ink, weight 500 (11px on mobile) |
| Progress label | 11px (10.5px compact) |
| Source badge | 9.5px uppercase |
| Kind badge | 10px uppercase |
| Rating | 13.5px; `/10` at 10px |

The first pass used 8–10px for these and was hard to read. The status dot grew from 5px to 8px, and
the status label moved from muted to ink, so the current state is legible without opening the menu.

**Responsive parameter contract.** Every UI value has a desktop and a mobile form. The values live as
custom properties on `:root` (`--type-*`, `--shelf-gap`, `--card-*`, `--status-height`); the
breakpoints override the tokens, never individual rules. A new element must add its token here and
its mobile override, or it will not respond.

| Parameter | Desktop (1440) | ≤1000 | ≤760 / 390 |
|---|---|---|---|
| Shelf columns | 4 (3 at ≤1180) | 3 | 2 |
| Shelf gap | 18px | 16px | 12px (10px at ≤480) |
| Card radius / padding | 18px · 9/9/12 | same | 15px · 7/7/10 |
| Card title | 15px | 14.5px | 14px |
| Metadata | 12px | 11.5px | 11.5px |
| Status select | 11.5px | 11px | 11px |
| Progress label | 11px | 10.5px | 10.5px |
| Kind badge | 10px | 10px | 9.5px |
| Source badge | 9.5px | 9.5px | 9.5px |
| Main padding | 38px | 26px | 18px |
| Sidebar | 244px fixed | sticky top bar | logo row |
| Filters | pills + selects | pills | sticky button + bottom sheet |
| Dialogs | centred, max 520px | centred | bottom sheet |

Mobile tap targets are 44px minimum for the bottom nav, search, filter and add controls; the status
select is 30px tall with a 24px chevron zone.

**Compact view.** A grid/compact toggle sits in the shelf toolbar (and in the mobile toolbar). Compact
turns each card into a 44px-cover row: title and metadata on the left, status, progress and rating on
the right. Hover lift is disabled, remove buttons stay visible, and the choice persists in
`localStorage["omnibus-view"]`. The switch uses `document.startViewTransition` when available.

**Mobile filters.** Below 760px the status pills and sort/kind selects collapse into a sticky
`All titles · 13` button. It opens a bottom sheet with the seven statuses (each with its semantic
dot), kind and sort, a Reset and a `Show N titles` button. Choosing a status applies it and closes
the sheet; the trigger dot and label follow the active filter.

**Motion.** Covers fade in when decoded; buttons take a 1–2px press; the compact switch cross-fades;
card hover lift is 2–3px. Everything is disabled under `prefers-reduced-motion`.

---

## 5. Port notes for `apps/web`

1. **Tokens first.** Add the light, dark and five accent blocks to the single stylesheet in
   `apps/web/index.html`. Keep the existing paper/ink tokens; only the accent trio is new.
2. **No-flash script.** Put a tiny inline script in `<head>` that reads the stored keys and sets
   `data-theme` / `data-accent` before React mounts. Do not wait for a provider.
3. **One component.** Build `AppearanceDialog` with a native `<dialog>`, a three-way theme
   segmented control, five radio swatches, a custom colour row and a live preview. No component
   library.
4. **One context.** A small `AppearanceProvider` owns `theme` and `accent`, writes storage, listens
   to `matchMedia("(prefers-color-scheme: dark)")` when the preference is `system`, and sets the
   root attributes. Everything else reads CSS variables.
5. **Port the guard.** Move `deriveAccent()` into a small utility and unit-test it: pale and neon
   picks, both themes, and the soft-tint loop. Never write a raw custom hex into `--accent`.
6. **Density.** Add the grid/compact toggle as a persisted local preference; do not put it in the
   URL or the API. Keep the compact row a pure CSS transform of the same card markup.
7. **Mobile sheet.** Reuse the same filter state for pills and the sheet. The sheet is a native
   `<dialog>` anchored to the bottom; the trigger shows the active status dot and count.
8. **Keep semantics.** Do not let the accent replace status colours. Do not use accent text below
   4.5:1; the presets are curated for this reason.
9. **Per-device for v1.** No backend change is required. If per-account sync is wanted later, store
   the values on the user profile and treat local storage as a cache.
10. **Tests.** Toggle theme and accent; reload; navigate between routes; simulate system dark/light;
    open/close both dialogs by mouse, keyboard and `Esc`; verify focus returns to the trigger;
    switch grid/compact and reload; filter to every status on mobile and desktop; run the contrast
    pairs above in both themes.
11. **Remove the preview params.** `?theme=`, `?accent=`, `?panel=`, `?view=` and `?capture=1` exist
    only so this folder can be screenshotted and shared. Do not ship them.

### Deliberate limits

- **The custom picker changes lightness, not hue.** A pale pick becomes a deeper version of itself;
  the dialog shows the corrected hex and the ratio so the result is never a surprise.
- **No per-medium accent.** One accent across the whole library keeps the product coherent; a
  different accent per kind would turn the shelf into a colour chart.
- **Compact is list-only.** Discover stays in result rows; there is no compact grid for search.
- **Chrome only.** The screenshots and measurements were taken in Chromium. Safari and Firefox were
  not re-run for this iteration; the CSS uses widely supported features (`:has`, `<dialog>`,
  `matchMedia`, `color-mix`), but they should get a real pass before build.

---

## 6. Files

| File | What it is |
|---|---|
| `shelf/style.css` | tokens, accent blocks, dialog, compact rows, filter sheet and swatch styles |
| `shelf/app.js` | theme/accent/custom guard, view density, filters, cover-load motion |
| `shelf/list.html` | sidebar trigger, topline trigger, appearance dialog, filter sheet |
| `shelf/discover.html` | same appearance system on the search screen |
| `shelf/appearance.jpg` | dialog, light + Forest |
| `shelf/appearance-dark.jpg` | dialog, dark + Indigo |
| `shelf/appearance-custom.jpg` | custom accent, corrected and measured |
| `shelf/list-compact.jpg` | compact rows at 1440 |
| `shelf/list-dark.jpg` | dark + Forest |
| `shelf/list-dark-indigo.jpg` | dark + Indigo |
| `shelf/list-light-plum.jpg` | light + Plum |
| `shelf/discover-dark-ocean.jpg` | dark + Ocean, partial-results state |
| `shelf/list-390.jpg` | mobile shelf |
| `shelf/filters-390.jpg` | mobile filter sheet |
| `shelf/appearance-390.jpg` | mobile appearance dialog |
| `shelf/discover-390.jpg` | mobile discover |

Verified at 1440, 1024 and 390 px in both themes: no horizontal overflow, no console errors, both
dialogs fit every viewport, the filter sheet closes on selection, and preferences survive reload and
navigation.

The mockup links `style.css` and `app.js` with a `?v=N` suffix. Bump `N` when either file changes so
a normal reload picks up the new assets; after an HTML change, one hard reload is still needed.
