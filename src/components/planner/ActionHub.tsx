import { CalendarClock, Home, RefreshCw, Repeat } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import type { AirQualityData, UserLifestyleProfile } from '../../types'
import type { ActionPlanResponse } from '../../types/schemas'
import { AlternativesPanel } from './AlternativesPanel'
import { IndoorHacksPanel } from './IndoorHacksPanel'
import { RoutineTimeline } from './RoutineTimeline'
import { WeeklyImpactSummary } from './WeeklyImpactSummary'

type HubTab = 'routine' | 'hacks' | 'alternatives'

interface ActionHubProps {
  readonly airQuality: AirQualityData
  readonly profile: UserLifestyleProfile
  readonly plan: ActionPlanResponse | null
  readonly isGenerating: boolean
  readonly isDemoMode: boolean
  readonly notice: string | null
  readonly error: string | null
  readonly onRetry: () => void
}

const TABS: readonly {
  readonly id: HubTab
  readonly label: string
  readonly icon: typeof CalendarClock
}[] = [
  { id: 'routine', label: 'Low-Emission Routines', icon: CalendarClock },
  { id: 'hacks', label: 'Indoor Air Quality Hacks', icon: Home },
  { id: 'alternatives', label: 'Sustainable Alternatives', icon: Repeat },
]

/**
 * Accessible three-pillar Action Hub with keyboard-navigable tabs,
 * interactive habit commitment tracking, and live weekly impact calculation.
 */
export function ActionHub({
  airQuality,
  profile,
  plan,
  isGenerating,
  isDemoMode,
  notice,
  error,
  onRetry,
}: ActionHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>('routine')
  const [committedIds, setCommittedIds] = useState<ReadonlySet<string>>(
    () => new Set(['routine-Night']),
  )
  const baseId = useId()

  const toggleCommit = (id: string) => {
    setCommittedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TABS.length - 1
    else return

    event.preventDefault()
    const targetTab = TABS[nextIndex]
    if (targetTab) {
      setActiveTab(targetTab.id)
      document.getElementById(`${baseId}-tab-${targetTab.id}`)?.focus()
    }
  }

  const totalActions = plan
    ? plan.dailyRoutine.length +
      plan.indoorAirHacks.length +
      plan.sustainableAlternatives.length
    : 0

  return (
    <section
      aria-labelledby="action-hub-heading"
      className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="action-hub-heading" className="text-lg font-semibold text-ink-primary">
              {plan ? plan.headline : 'Tailored Smog Action Hub'}
            </h2>
            {isDemoMode && (
              <span className="rounded-full border border-border-strong bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                Demo Mode
              </span>
            )}
          </div>
          {plan && <p className="mt-1 text-xs text-ink-secondary">{plan.riskSummary}</p>}
          {notice && <p className="mt-1 text-[11px] text-ink-muted">{notice}</p>}
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={isGenerating}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin text-accent' : ''}`}
            aria-hidden="true"
          />
          <span>Regenerate</span>
        </button>
      </div>

      {/* Live Weekly Impact Summary */}
      <div className="mt-4">
        <WeeklyImpactSummary
          airQuality={airQuality}
          profile={profile}
          committedIds={committedIds}
          totalAvailableActions={totalActions}
        />
      </div>

      {/* Error Recovery */}
      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-status-unhealthy/45 bg-status-unhealthy/10 p-3 text-xs text-ink-primary"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-status-unhealthy px-2.5 py-1 font-semibold text-canvas"
          >
            Retry
          </button>
        </div>
      )}

      {/* Accessible Tablist */}
      <div
        role="tablist"
        aria-label="Action plan pillars"
        className="mt-5 flex flex-wrap gap-2 border-b border-border-subtle pb-3"
      >
        {TABS.map((tab, index) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                selected
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Content / Skeleton */}
      <div className="mt-4">
        {isGenerating && !plan ? (
          <div className="space-y-3" aria-busy="true" aria-label="Generating tailored smog plan">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-xl border border-border-subtle bg-surface-elevated"
              />
            ))}
          </div>
        ) : plan ? (
          <>
            <div
              id={`${baseId}-panel-routine`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-routine`}
              hidden={activeTab !== 'routine'}
            >
              {activeTab === 'routine' && (
                <RoutineTimeline
                  items={plan.dailyRoutine}
                  committedIds={committedIds}
                  onToggleCommit={toggleCommit}
                />
              )}
            </div>

            <div
              id={`${baseId}-panel-hacks`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-hacks`}
              hidden={activeTab !== 'hacks'}
            >
              {activeTab === 'hacks' && (
                <IndoorHacksPanel
                  hacks={plan.indoorAirHacks}
                  committedIds={committedIds}
                  onToggleCommit={toggleCommit}
                />
              )}
            </div>

            <div
              id={`${baseId}-panel-alternatives`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-alternatives`}
              hidden={activeTab !== 'alternatives'}
            >
              {activeTab === 'alternatives' && (
                <AlternativesPanel
                  alternatives={plan.sustainableAlternatives}
                  committedIds={committedIds}
                  onToggleCommit={toggleCommit}
                />
              )}
            </div>

            <p className="mt-4 text-[11px] text-ink-muted">{plan.safetyDisclaimer}</p>
          </>
        ) : null}
      </div>
    </section>
  )
}
