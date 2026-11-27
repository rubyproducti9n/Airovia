import { KeyRound, Loader2, MapPin, Search, Shield, Sparkles, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { searchCitySuggestions, type GeocodedPlace } from '../../services/airQualityService'
import { validateLocationQuery } from '../../utils/sanitize'

const QUICK_SMOG_CITIES = ['Delhi', 'Lucknow', 'Pune', 'Lahore'] as const

interface HeaderBarProps {
  readonly selectedCity: string
  readonly isLoadingCity: boolean
  readonly cityError: string | null
  readonly isDemoMode: boolean
  readonly hasApiKey: boolean
  readonly onSelectCity: (city: string) => void
  readonly onSelectPlace: (place: GeocodedPlace) => void
  readonly onUpdateApiKey: (key: string) => void
  readonly onClearApiKey: () => void
}

/**
 * Top navigation header with brand identity, 350ms debounced Open-Meteo
 * city autocomplete, quick-select smog cities, and session-only API key modal.
 */
export function HeaderBar({
  selectedCity,
  isLoadingCity,
  cityError,
  isDemoMode,
  hasApiKey,
  onSelectCity,
  onSelectPlace,
  onUpdateApiKey,
  onClearApiKey,
}: HeaderBarProps) {
  const [query, setQuery] = useState(selectedCity)
  const [suggestions, setSuggestions] = useState<readonly GeocodedPlace[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [validationMsg, setValidationMsg] = useState<string | null>(null)

  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false)
  const [apiKeyDraft, setApiKeyDraft] = useState('')

  const listboxId = useId()
  const keyInputId = useId()
  const searchAbortRef = useRef<AbortController | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const trimmed = query.trim()
    if (!isDropdownOpen || trimmed.length < 2 || trimmed.toLowerCase() === selectedCity.toLowerCase()) {
      return
    }

    const validation = validateLocationQuery(trimmed)
    if (!validation.valid) {
      return
    }

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort()
      const controller = new AbortController()
      searchAbortRef.current = controller
      setIsSearching(true)

      try {
        const results = await searchCitySuggestions(validation.sanitized, controller.signal)
        if (!controller.signal.aborted) {
          setSuggestions(results)
          setActiveIndex(results.length > 0 ? 0 : -1)
        }
      } catch {
        // AbortError or silent autocomplete fallback
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false)
        }
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      searchAbortRef.current?.abort()
    }
  }, [query, isDropdownOpen, selectedCity])

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    if (!isKeyModalOpen) return
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setIsKeyModalOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isKeyModalOpen])

  const commitPlace = (place: GeocodedPlace) => {
    setQuery(place.name)
    setIsDropdownOpen(false)
    setSuggestions([])
    setValidationMsg(null)
    onSelectPlace(place)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (isDropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      commitPlace(suggestions[activeIndex]!)
      return
    }
    const validation = validateLocationQuery(query)
    if (!validation.valid) {
      setValidationMsg(validation.error ?? 'Enter a valid city name.')
      return
    }
    setValidationMsg(null)
    setIsDropdownOpen(false)
    onSelectCity(validation.sanitized)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || suggestions.length === 0) {
      if (event.key === 'Escape') setIsDropdownOpen(false)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsDropdownOpen(false)
    }
  }

  const handleSaveKey = (event: FormEvent) => {
    event.preventDefault()
    onUpdateApiKey(apiKeyDraft)
    setApiKeyDraft('')
    setIsKeyModalOpen(false)
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-canvas/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/40 bg-accent/15 text-accent">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-ink-primary">
                AirGuard
              </span>
              <p className="text-xs text-ink-muted">Winter Smog &amp; IAQ Navigator</p>
            </div>
          </div>

          {/* City search autocomplete */}
          <div ref={containerRef} className="relative order-3 w-full md:order-2 md:max-w-md md:flex-1">
            <form onSubmit={handleSubmit} role="search" aria-label="Search city air quality">
              <label htmlFor="city-search-input" className="sr-only">
                Search city for live air quality
              </label>
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="city-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => {
                    const next = e.target.value
                    setQuery(next)
                    setIsDropdownOpen(true)
                    const trimmed = next.trim()
                    if (trimmed.length < 2) {
                      setSuggestions([])
                      setValidationMsg(null)
                      setIsSearching(false)
                    } else {
                      const check = validateLocationQuery(trimmed)
                      if (!check.valid) {
                        setValidationMsg(check.error ?? 'Invalid place name.')
                        setSuggestions([])
                        setIsSearching(false)
                      } else {
                        setValidationMsg(null)
                      }
                    }
                  }}
                  onFocus={() => setIsDropdownOpen(true)}
                  onKeyDown={handleKeyDown}
                  placeholder="Search city (e.g., Delhi, Lucknow, Pune)..."
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={isDropdownOpen && suggestions.length > 0}
                  aria-controls={listboxId}
                  aria-activedescendant={
                    activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
                  }
                  className="w-full rounded-lg border border-border-subtle bg-surface py-2 pr-20 pl-9 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent"
                />
                {(isSearching || isLoadingCity) && (
                  <Loader2
                    className="absolute right-14 h-4 w-4 animate-spin text-accent"
                    aria-label="Searching cities"
                  />
                )}
                <button
                  type="submit"
                  className="absolute right-1.5 rounded-md bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                >
                  Go
                </button>
              </div>
            </form>

            {(validationMsg || cityError) && (
              <p role="alert" className="mt-1 text-xs text-status-unhealthy">
                {validationMsg ?? cityError}
              </p>
            )}

            {isDropdownOpen && suggestions.length > 0 && (
              <ul
                id={listboxId}
                role="listbox"
                aria-label="City suggestions"
                className="absolute right-0 left-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-lg border border-border-strong bg-surface-elevated p-1 shadow-xl"
              >
                {suggestions.map((place, index) => {
                  const isActive = index === activeIndex
                  const region = [place.coordinates.admin1, place.coordinates.country]
                    .filter(Boolean)
                    .join(', ')
                  return (
                    <li
                      key={`${place.name}-${place.coordinates.latitude}-${place.coordinates.longitude}`}
                      id={`${listboxId}-opt-${index}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onClick={() => commitPlace(place)}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm ${
                          isActive
                            ? 'bg-accent/15 text-ink-primary'
                            : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          {place.name}
                        </span>
                        {region && <span className="text-xs text-ink-muted">{region}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* API Key / Demo Mode Badge */}
          <div className="order-2 flex items-center gap-2 md:order-3">
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                hasApiKey && !isDemoMode
                  ? 'border-accent/45 bg-accent/12 text-accent hover:bg-accent/20'
                  : 'border-border-strong bg-surface-elevated text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
              }`}
              aria-label="Configure Gemini API key or view Demo Mode status"
            >
              {hasApiKey && !isDemoMode ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gemini Live</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Demo Mode</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick-select severe winter smog cities */}
        <nav
          aria-label="Quick city air quality presets"
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <span className="text-ink-muted">Winter Smog Watch:</span>
          {QUICK_SMOG_CITIES.map((city) => {
            const isSelected = selectedCity.toLowerCase() === city.toLowerCase()
            return (
              <button
                key={city}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setQuery(city)
                  setSuggestions([])
                  setValidationMsg(null)
                  setIsDropdownOpen(false)
                  onSelectCity(city)
                }}
                className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  isSelected
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                }`}
              >
                {city}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Session-only API Key Modal */}
      {isKeyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="api-key-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-border-strong bg-surface p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="api-key-dialog-title" className="text-base font-semibold text-ink-primary">
                  Gemini API Session Override
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  Stored only in <code className="text-accent">sessionStorage</code> for this tab
                  and cleared automatically when closed. Without a key, AirGuard runs deterministic
                  Demo Mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsKeyModalOpen(false)}
                aria-label="Close API key settings"
                className="rounded-md p-1 text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveKey} className="mt-4 space-y-3">
              <div>
                <label htmlFor={keyInputId} className="block text-xs font-medium text-ink-secondary">
                  Gemini API Key
                </label>
                <input
                  id={keyInputId}
                  type="password"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={hasApiKey ? '•••••••••••••••• (key active)' : 'Paste AIza... key'}
                  autoComplete="off"
                  className="mt-1.5 w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {hasApiKey ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClearApiKey()
                      setIsKeyModalOpen(false)
                    }}
                    className="rounded-lg border border-border-strong px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                  >
                    Revert to Demo Mode
                  </button>
                ) : (
                  <span className="text-xs text-ink-muted">No key stored in localStorage.</span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsKeyModalOpen(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={apiKeyDraft.trim().length === 0}
                    className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Save for Session
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  )
}
