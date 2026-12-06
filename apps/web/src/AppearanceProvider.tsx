import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { CSSProperties, ReactNode } from 'react'
import {
  ACCENT_PRESETS,
  STORAGE_KEYS,
  THEMES,
  applyAppearance,
  deriveAccent,
  normaliseHex,
  readAccent,
  readCustom,
  readTheme,
  readView,
  resolveTheme,
  systemPrefersDark,
  writeStored,
  type Accent,
  type ResolvedTheme,
  type Theme,
  type View,
} from './appearance'

type AppearanceContextValue = {
  theme: Theme
  accent: Accent
  custom: string
  view: View
  resolved: ResolvedTheme
  setTheme: (theme: Theme) => void
  setAccent: (accent: Accent) => void
  setCustom: (hex: string) => void
  setView: (view: View) => void
}

const AppearanceContext = createContext<AppearanceContextValue | undefined>(undefined)

const THEME_LABELS: Record<Theme, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme)
  const [accent, setAccentState] = useState<Accent>(readAccent)
  const [custom, setCustomState] = useState<string>(readCustom)
  const [view, setViewState] = useState<View>(readView)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolved = resolveTheme(theme, systemDark)

  useEffect(() => {
    writeStored(STORAGE_KEYS.theme, theme)
  }, [theme])
  useEffect(() => {
    writeStored(STORAGE_KEYS.accent, accent)
  }, [accent])
  useEffect(() => {
    writeStored(STORAGE_KEYS.custom, custom)
  }, [custom])
  useEffect(() => {
    writeStored(STORAGE_KEYS.view, view)
  }, [view])

  useEffect(() => {
    applyAppearance(resolved, accent, custom)
  }, [resolved, accent, custom])

  const setTheme = useCallback((next: Theme) => setThemeState(next), [])
  const setAccent = useCallback((next: Accent) => setAccentState(next), [])
  const setCustom = useCallback((hex: string) => {
    const normalised = normaliseHex(hex)
    if (normalised) setCustomState(normalised)
  }, [])
  const setView = useCallback((next: View) => setViewState(next), [])

  const value = useMemo<AppearanceContextValue>(
    () => ({ theme, accent, custom, view, resolved, setTheme, setAccent, setCustom, setView }),
    [theme, accent, custom, view, resolved, setTheme, setAccent, setCustom, setView],
  )

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}

export function useAppearance(): AppearanceContextValue {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('useAppearance must be used inside <AppearanceProvider>')
  return value
}

type AppearanceDialogProps = {
  open: boolean
  onClose: () => void
}

export function AppearanceDialog({ open, onClose }: AppearanceDialogProps) {
  const { theme, accent, custom, resolved, setTheme, setAccent, setCustom } = useAppearance()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const customDerived = useMemo(() => deriveAccent(custom, resolved), [custom, resolved])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const customSwatchStyle = {
    '--sw': customDerived.accent,
    '--sw-ink': customDerived.on,
  } as CSSProperties

  return (
    <dialog
      ref={dialogRef}
      className="appearance"
      aria-labelledby="appearance-title"
      onClose={onClose}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <div className="appearance-head">
        <div>
          <h2 id="appearance-title">Appearance</h2>
          <p>Theme and accent for this device.</p>
        </div>
        <button type="button" className="appearance-close" aria-label="Close appearance" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="appearance-body">
        <fieldset className="field">
          <legend>Theme</legend>
          <div className="seg">
            {THEMES.map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={theme === value}
                  onChange={() => setTheme(value)}
                />
                <span>{THEME_LABELS[value]}</span>
              </label>
            ))}
          </div>
          {theme === 'system' && (
            <p className="theme-note" aria-live="polite">
              Following your device — currently {resolved === 'dark' ? 'Dark' : 'Light'}.
            </p>
          )}
        </fieldset>

        <fieldset className="field">
          <legend>Accent</legend>
          <div className="swatches">
            {ACCENT_PRESETS.map((preset) => (
              <label key={preset.id} className="swatch-opt">
                <input
                  type="radio"
                  name="accent"
                  value={preset.id}
                  checked={accent === preset.id}
                  onChange={() => setAccent(preset.id)}
                />
                <span className={`swatch-dot sw-${preset.id}`} aria-hidden="true" />
                <span className="swatch-name">{preset.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="custom-accent" data-active={accent === 'custom'}>
          <span className="custom-label">Custom</span>
          <span className="swatch-dot" style={customSwatchStyle} aria-hidden="true" />
          <input
            className="custom-color"
            type="color"
            value={custom}
            aria-label="Custom accent colour"
            onChange={(event) => {
              setCustom(event.target.value)
              setAccent('custom')
            }}
          />
          <span className="custom-hex">{custom.toUpperCase()}</span>
          <span className="aa-badge">AA {customDerived.ratio.toFixed(1)}:1</span>
        </div>
        <p className="custom-note">Shade is adjusted automatically to keep 4.5:1 contrast.</p>

        <div className="appearance-preview" aria-hidden="true">
          <span className="preview-pill">Watching</span>
          <span className="preview-track">
            <span />
          </span>
          <span className="preview-add">+ Add title</span>
        </div>

        <div className="appearance-foot">
          <span>Saved on this device.</span>
          <span>
            <kbd>Esc</kbd> to close
          </span>
        </div>
      </div>
    </dialog>
  )
}
