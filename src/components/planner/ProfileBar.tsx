import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import type {
  AssistantMode,
  BudgetTier,
  CommuteMode,
  HouseholdSensitivity,
  UserLifestyleProfile,
} from '../../types'

interface ProfileBarProps {
  readonly committedProfile: UserLifestyleProfile
  readonly onApplyProfile: (nextProfile: UserLifestyleProfile) => void
  readonly isUpdatingPlan: boolean
}

const SENSITIVITY_OPTIONS: readonly {
  readonly id: HouseholdSensitivity
  readonly label: string
}[] = [
  { id: 'children', label: 'Children' },
  { id: 'elderly', label: 'Elderly' },
  { id: 'respiratory', label: 'Respiratory / Asthma' },
  { id: 'cardiac', label: 'Cardiac' },
]

const COMMUTE_OPTIONS: readonly { readonly id: CommuteMode; readonly label: string }[] = [
  { id: 'private-car', label: 'Car' },
  { id: 'two-wheeler', label: 'Two-wheeler' },
  { id: 'public-transit', label: 'Public Transit' },
  { id: 'work-from-home', label: 'WFH' },
]

const BUDGET_OPTIONS: readonly { readonly id: BudgetTier; readonly label: string }[] = [
  { id: 'free', label: 'Zero-Cost Only' },
  { id: 'low-cost', label: 'Under ₹2,000 DIY' },
  { id: 'moderate', label: 'Flexible' },
]

function profilesMatch(a: UserLifestyleProfile, b: UserLifestyleProfile): boolean {
  return (
    a.mode === b.mode &&
    a.householdSize === b.householdSize &&
    a.commuteMode === b.commuteMode &&
    a.budgetTier === b.budgetTier &&
    a.hasHepaPurifier === b.hasHepaPurifier &&
    a.sensitivities.length === b.sensitivities.length &&
    a.sensitivities.every((s) => b.sensitivities.includes(s))
  )
}

/**
 * Compact Family vs Community/RWA lifestyle profile switcher.
 * Edits stay local in draft state until the user confirms "Update Tailored Plan"
 * to prevent wasted API calls on every toggle click.
 */
export function ProfileBar({
  committedProfile,
  onApplyProfile,
  isUpdatingPlan,
}: ProfileBarProps) {
  const [draft, setDraft] = useState<UserLifestyleProfile>(committedProfile)
  const [isExpanded, setIsExpanded] = useState(true)

  const isDirty = !profilesMatch(draft, committedProfile)

  const toggleMode = (mode: AssistantMode) => {
    setDraft((prev) => ({
      ...prev,
      mode,
      householdSize:
        mode === 'community' && prev.householdSize < 10
          ? 25
          : mode === 'family' && prev.householdSize > 12
            ? 4
            : prev.householdSize,
    }))
  }

  const toggleSensitivity = (item: HouseholdSensitivity) => {
    setDraft((prev) => {
      const exists = prev.sensitivities.includes(item)
      const filtered = prev.sensitivities.filter((s) => s !== item && s !== 'general')
      const next = exists ? filtered : [...filtered, item]
      return {
        ...prev,
        sensitivities: next.length > 0 ? next : ['general'],
      }
    })
  }

  const adjustSize = (delta: number) => {
    setDraft((prev) => {
      const max = prev.mode === 'community' ? 500 : 15
      const nextSize = Math.min(max, Math.max(1, prev.householdSize + delta))
      return { ...prev, householdSize: nextSize }
    })
  }

  const activeBudgetLabel =
    BUDGET_OPTIONS.find((b) => b.id === draft.budgetTier)?.label ?? draft.budgetTier
  const activeCommuteLabel =
    COMMUTE_OPTIONS.find((c) => c.id === draft.commuteMode)?.label ?? draft.commuteMode

  return (
    <section
      aria-labelledby="profile-bar-heading"
      className="rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="profile-bar-heading" className="sr-only">
            Family and Community Lifestyle Profile
          </h2>

          {/* Segmented Family / Community Mode Toggle */}
          <div
            role="radiogroup"
            aria-label="Advisory mode"
            className="inline-flex rounded-xl border border-border-subtle bg-canvas p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={draft.mode === 'family'}
              onClick={() => toggleMode('family')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                draft.mode === 'family'
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Family Mode</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={draft.mode === 'community'}
              onClick={() => toggleMode('community')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                draft.mode === 'community'
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Community / RWA Mode</span>
            </button>
          </div>

          <p className="text-xs text-ink-secondary">
            {draft.householdSize} {draft.mode === 'community' ? 'residents' : 'people'} •{' '}
            {activeCommuteLabel} • {activeBudgetLabel}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Profile</span>
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onApplyProfile(draft)}
            disabled={!isDirty || isUpdatingPlan}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              isDirty
                ? 'bg-accent text-accent-ink hover:bg-accent-strong'
                : 'border border-border-subtle bg-surface-elevated text-ink-muted'
            } disabled:cursor-not-allowed`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isUpdatingPlan ? 'Updating...' : 'Update Tailored Plan'}</span>
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="mt-4 grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Household / Community Size */}
          <div>
            <span className="block text-xs font-medium text-ink-muted">
              {draft.mode === 'community' ? 'Community / RWA Size' : 'Household Size'}
            </span>
            <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-2 py-1">
              <button
                type="button"
                onClick={() => adjustSize(draft.mode === 'community' ? -5 : -1)}
                aria-label="Decrease group size"
                className="rounded p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-10 text-center font-mono text-sm font-semibold text-ink-primary">
                {draft.householdSize}
              </span>
              <button
                type="button"
                onClick={() => adjustSize(draft.mode === 'community' ? 5 : 1)}
                aria-label="Increase group size"
                className="rounded p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Sensitive Groups */}
          <div>
            <span className="block text-xs font-medium text-ink-muted">Sensitive Groups</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SENSITIVITY_OPTIONS.map((item) => {
                const active = draft.sensitivities.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSensitivity(item.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Primary Commute */}
          <div>
            <span className="block text-xs font-medium text-ink-muted">Primary Commute</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COMMUTE_OPTIONS.map((item) => {
                const active = draft.commuteMode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, commuteMode: item.id }))}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Budget Tier */}
          <div>
            <span className="block text-xs font-medium text-ink-muted">Budget Tier</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {BUDGET_OPTIONS.map((item) => {
                const active = draft.budgetTier === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraft((prev) => ({ ...prev, budgetTier: item.id }))}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
