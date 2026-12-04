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
| Accent | Forest, Indigo, Plum, Clay, Ocean | Forest | `localStorage["omnibus-accent"]` |

- **System** follows `prefers-color-scheme` and updates live when the OS changes.
- An inline `<head>` script applies the stored theme and accent **before first paint**, so there is
  no flash of the wrong theme.
- Preferences are shared by every page on the same origin, so switching from My list to Discover
  keeps the choice.
- The Appearance dialog is a native `<dialog>`: focus is trapped, `Esc` closes, clicking the
  backdrop closes, and the trigger is restored on close.
- The accent changes **actions, active navigation, progress and focus**. Semantic status colours
  (reading amber, dropped red) never move with the accent.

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

`data-theme` is `light` or `dark`; `data-accent` is one of the five names. The base surfaces, ink,
muted and lines live under `:root` and `html[data-theme="dark"]`; accent blocks override the three
accent tokens.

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

## 4. Port notes for `apps/web`

1. **Tokens first.** Add the light, dark and five accent blocks to the single stylesheet in
   `apps/web/index.html`. Keep the existing paper/ink tokens; only the accent trio is new.
2. **No-flash script.** Put a tiny inline script in `<head>` that reads the two storage keys and
   sets `data-theme` / `data-accent` before React mounts. Do not wait for a provider.
3. **One component.** Build `AppearanceDialog` with a native `<dialog>`, a three-way theme
   segmented control, five radio swatches and a live preview. No component library.
4. **One context.** A small `AppearanceProvider` owns `theme` and `accent`, writes storage, listens
   to `matchMedia("(prefers-color-scheme: dark)")` when the preference is `system`, and sets the
   root attributes. Everything else reads CSS variables.
5. **Keep semantics.** Do not let the accent replace status colours. Do not use accent text below
   4.5:1; the presets are curated for this reason.
6. **Per-device for v1.** No backend change is required. If per-account sync is wanted later, store
   the two values on the user profile and treat local storage as a cache.
7. **Tests.** Toggle theme and accent; reload; navigate between routes; simulate system dark/light;
   open/close the dialog by mouse, keyboard and `Esc`; verify focus returns to the trigger; run the
   contrast pairs above in both themes.
8. **Remove the preview params.** `?theme=`, `?accent=`, `?panel=1` and `?capture=1` exist only so
   this folder can be screenshotted and shared. Do not ship them.

### Deliberate limits

- **No custom hex picker.** Arbitrary colours cannot be guaranteed to pass AA, and a picker without
  a contrast guard would ship an accessibility bug. A custom option should compute contrast and
  refuse (or auto-correct) anything below 4.5:1.
- **No per-medium accent.** One accent across the whole library keeps the product coherent; a
  different accent per kind would turn the shelf into a colour chart.
- **Chrome only.** The screenshots and measurements were taken in Chromium. Safari and Firefox were
  not re-run for this iteration; the CSS uses widely supported features (`:has`, `<dialog>`,
  `matchMedia`), but they should get a real pass before build.

---

## 5. Files

| File | What it is |
|---|---|
| `shelf/style.css` | tokens, accent blocks, dialog and swatch styles |
| `shelf/list.html` | sidebar trigger, topline trigger, dialog, storage logic |
| `shelf/discover.html` | same appearance system on the search screen |
| `shelf/appearance.jpg` | dialog, light + Forest |
| `shelf/appearance-dark.jpg` | dialog, dark + Indigo |
| `shelf/list-dark.jpg` | dark + Forest |
| `shelf/list-dark-indigo.jpg` | dark + Indigo |
| `shelf/list-light-plum.jpg` | light + Plum |
| `shelf/discover-dark-ocean.jpg` | dark + Ocean, partial-results state |
| `shelf/list-390.jpg` | mobile shelf |
| `shelf/discover-390.jpg` | mobile discover |

Verified at 1440, 1024 and 390 px in both themes: no horizontal overflow, no console errors, the
dialog fits every viewport, and preferences survive reload and navigation.
