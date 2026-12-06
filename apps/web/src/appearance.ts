/**
 * Appearance tokens for the Shelf UI.
 *
 * Theme, accent and density are per-device preferences. The accent also tints
 * the neutral surfaces, so a custom colour derives a whole surface family and
 * is corrected until the accent clears AA against that family.
 */

export const THEMES = ['light', 'dark', 'system'] as const
export type Theme = (typeof THEMES)[number]

export const ACCENTS = ['forest', 'indigo', 'plum', 'terracotta', 'ocean', 'custom'] as const
export type Accent = (typeof ACCENTS)[number]
export type PresetAccent = Exclude<Accent, 'custom'>

export const VIEWS = ['grid', 'compact'] as const
export type View = (typeof VIEWS)[number]

export type ResolvedTheme = 'light' | 'dark'

export const STORAGE_KEYS = {
  theme: 'omnibus-theme',
  accent: 'omnibus-accent',
  custom: 'omnibus-accent-custom',
  view: 'omnibus-view',
} as const

export type AccentPreset = {
  id: PresetAccent
  name: string
  light: string
  dark: string
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'forest', name: 'Forest', light: '#2c6448', dark: '#8fc7a8' },
  { id: 'indigo', name: 'Indigo', light: '#3d4f9f', dark: '#b3bdff' },
  { id: 'plum', name: 'Plum', light: '#7a2f63', dark: '#eaaed8' },
  { id: 'terracotta', name: 'Clay', light: '#a2482e', dark: '#f2ae95' },
  { id: 'ocean', name: 'Ocean', light: '#0f5e73', dark: '#8fd0e0' },
]

const DEFAULT_CUSTOM = '#c40069'

export type SurfacePalette = {
  bg: string
  surface: string
  surface2: string
  ink: string
  muted: string
  faint: string
  line: string
  lineStrong: string
  blush: string
}

export const SURFACE_VARS: Record<keyof SurfacePalette, string> = {
  bg: '--bg',
  surface: '--surface',
  surface2: '--surface-2',
  ink: '--ink',
  muted: '--muted',
  faint: '--faint',
  line: '--line',
  lineStrong: '--line-strong',
  blush: '--blush',
}

export type DerivedAccent = {
  accent: string
  on: string
  soft: string
  ratio: number
  surfaces: SurfacePalette
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, quota). Preferences are optional.
  }
}

export function readTheme(): Theme {
  const value = readStored(STORAGE_KEYS.theme)
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

export function readAccent(): Accent {
  const value = readStored(STORAGE_KEYS.accent)
  return ACCENTS.includes(value as Accent) ? (value as Accent) : 'forest'
}

export function readCustom(): string {
  return normaliseHex(readStored(STORAGE_KEYS.custom)) ?? DEFAULT_CUSTOM
}

export function readView(): View {
  return readStored(STORAGE_KEYS.view) === 'compact' ? 'compact' : 'grid'
}

export function normaliseHex(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const body = trimmed.slice(1)
    return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`.toLowerCase()
  }
  return null
}

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

export function resolveTheme(theme: Theme, systemDark: boolean): ResolvedTheme {
  if (theme === 'system') return systemDark ? 'dark' : 'light'
  return theme
}

/* ---------- colour maths ---------- */

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb {
  const body = hex.replace('#', '')
  return [
    Number.parseInt(body.slice(0, 2), 16),
    Number.parseInt(body.slice(2, 4), 16),
    Number.parseInt(body.slice(4, 6), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((value) => {
      const n = Math.max(0, Math.min(255, Math.round(value))).toString(16)
      return n.length === 1 ? `0${n}` : n
    })
    .join('')}`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return [h * 60, s * 100, l * 100]
}

function hue2rgb(p: number, q: number, t: number): number {
  let value = t
  if (value < 0) value += 1
  if (value > 1) value -= 1
  if (value < 1 / 6) return p + (q - p) * 6 * value
  if (value < 1 / 2) return q
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6
  return p
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = (((h % 360) + 360) % 360) / 360
  const sat = Math.max(0, Math.min(100, s)) / 100
  const light = Math.max(0, Math.min(100, l)) / 100
  if (sat === 0) {
    const v = Math.round(light * 255)
    return rgbToHex(v, v, v)
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat
  const p = 2 * light - q
  return rgbToHex(
    hue2rgb(p, q, hue + 1 / 3) * 255,
    hue2rgb(p, q, hue) * 255,
    hue2rgb(p, q, hue - 1 / 3) * 255,
  )
}

function luminance(hex: string): number {
  const channels = hexToRgb(hex).map((value) => {
    const v = value / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function contrast(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

function mix(a: string, b: string, amount: number): string {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  return rgbToHex(
    ca[0] + (cb[0] - ca[0]) * amount,
    ca[1] + (cb[1] - ca[1]) * amount,
    ca[2] + (cb[2] - ca[2]) * amount,
  )
}

/**
 * Neutral surfaces tinted by the accent hue. Same recipe as the preset blocks
 * in styles.css: near-white paper in light mode, near-black in dark mode, with
 * the hue carried only by the low-saturation channel.
 */
export function deriveSurfaces(hue: number, theme: ResolvedTheme): SurfacePalette {
  const h = ((hue % 360) + 360) % 360
  if (theme === 'dark') {
    return {
      bg: hslToHex(h, 14, 9),
      surface: hslToHex(h, 12, 13),
      surface2: hslToHex(h, 12, 16),
      ink: hslToHex(h, 30, 93),
      muted: hslToHex(h, 10, 70),
      faint: hslToHex(h, 8, 57),
      line: hslToHex(h, 10, 21),
      lineStrong: hslToHex(h, 10, 29),
      blush: hslToHex(h, 12, 18),
    }
  }
  return {
    bg: hslToHex(h, 22, 93),
    surface: hslToHex(h, 38, 98),
    surface2: hslToHex(h, 22, 89),
    ink: hslToHex(h, 14, 13),
    muted: hslToHex(h, 8, 38),
    faint: hslToHex(h, 9, 39),
    line: hslToHex(h, 20, 85),
    lineStrong: hslToHex(h, 20, 77),
    blush: hslToHex(h, 20, 92),
  }
}

/** Derive an accent that clears AA against its own tinted surfaces. */
export function deriveAccent(hex: string, theme: ResolvedTheme): DerivedAccent {
  const [rawHue, rawSat, rawLight] = rgbToHsl(...hexToRgb(hex))
  const h = rawHue
  const s = Math.max(18, Math.min(92, rawSat))
  const l = rawLight
  const surfaces = deriveSurfaces(h, theme)
  const surface = surfaces.surface
  const bg = surfaces.bg
  let accent: string | null = null
  let on: string | null = null

  for (let step = 0; step <= 100; step += 1) {
    const lightness = theme === 'dark' ? Math.min(100, l + step) : Math.max(0, l - step)
    const candidate = hslToHex(h, s, lightness)
    const white = contrast('#ffffff', candidate)
    const black = contrast('#000000', candidate)
    const ink = white >= black ? '#ffffff' : '#000000'
    if (contrast(candidate, surface) >= 4.6 && contrast(candidate, bg) >= 4.6 && Math.max(white, black) >= 4.6) {
      accent = candidate
      on = ink
      break
    }
    if (theme === 'dark' && lightness >= 100) break
    if (theme !== 'dark' && lightness <= 0) break
  }

  if (!accent || !on) {
    accent = theme === 'dark' ? '#ffffff' : '#000000'
    on = theme === 'dark' ? '#000000' : '#ffffff'
  }

  let soft: string | null = null
  for (let pct = 16; pct >= 3; pct -= 1) {
    const tint = mix(accent, surface, pct / 100)
    if (contrast(accent, tint) >= 4.6) {
      soft = tint
      break
    }
  }
  if (!soft) soft = mix(accent, surface, 0.03)

  return {
    accent,
    on,
    soft,
    ratio: Math.round(contrast(accent, surface) * 10) / 10,
    surfaces,
  }
}

const INLINE_VARS = ['--forest', '--on-forest', '--forest-soft', ...Object.values(SURFACE_VARS)]

/** Apply the resolved appearance to the document root. */
export function applyAppearance(theme: ResolvedTheme, accent: Accent, custom: string): DerivedAccent | null {
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.accent = accent
  for (const name of INLINE_VARS) root.style.removeProperty(name)
  if (accent !== 'custom') return null
  const derived = deriveAccent(custom, theme)
  root.style.setProperty('--forest', derived.accent)
  root.style.setProperty('--on-forest', derived.on)
  root.style.setProperty('--forest-soft', derived.soft)
  for (const key of Object.keys(SURFACE_VARS) as (keyof SurfacePalette)[]) {
    root.style.setProperty(SURFACE_VARS[key], derived.surfaces[key])
  }
  return derived
}
