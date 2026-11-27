import { ArrowRight, Check } from 'lucide-react'
import type { SustainableAlternative } from '../../types/schemas'
import { DirectImpactBlock } from './DirectImpactBlock'

interface AlternativesPanelProps {
  readonly alternatives: readonly SustainableAlternative[]
  readonly committedIds: ReadonlySet<string>
  readonly onToggleCommit: (id: string) => void
}

const AREA_LABELS = {
  commute: 'Clean Commute',
  energy: 'Home Energy',
  community: 'Community Practice',
} as const

/**
 * Side-by-side "Current Habit -> Smarter Alternative" cards with
 * interactive habit commitment toggles and Direct Impact panels.
 */
export function AlternativesPanel({
  alternatives,
  committedIds,
  onToggleCommit,
}: AlternativesPanelProps) {
  return (
    <div className="space-y-3">
      {alternatives.map((alt) => {
        const actionId = `alt-${alt.id}`
        const isCommitted = committedIds.has(actionId)

        return (
          <article
            key={alt.id}
            className={`rounded-xl border p-4 transition-colors ${
              isCommitted
                ? 'border-accent/50 bg-surface-elevated'
                : 'border-border-subtle bg-surface-elevated/70'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="rounded-full border border-border-strong bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-accent">
                  {AREA_LABELS[alt.practiceArea]}
                </span>
                <h4 className="mt-1.5 text-sm font-semibold text-ink-primary">{alt.title}</h4>
              </div>

              <button
                type="button"
                aria-pressed={isCommitted}
                onClick={() => onToggleCommit(actionId)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isCommitted
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-border-strong bg-canvas text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isCommitted ? 'Committed' : 'Adopt Swap'}</span>
              </button>
            </div>

            {/* Side-by-side habit comparison */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
              <div className="rounded-lg border border-border-subtle bg-canvas/80 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Current Habit
                </p>
                <p className="mt-1 text-xs text-ink-secondary">{alt.currentPractice}</p>
              </div>

              <div className="flex justify-center">
                <ArrowRight
                  className="h-4 w-4 rotate-90 text-accent sm:rotate-0"
                  aria-hidden="true"
                />
              </div>

              <div className="rounded-lg border border-status-good/40 bg-status-good/8 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-status-good">
                  Smarter Alternative
                </p>
                <p className="mt-1 text-xs text-ink-primary">{alt.recommendedSwap}</p>
              </div>
            </div>

            <DirectImpactBlock impact={alt.directImpact} />
          </article>
        )
      })}
    </div>
  )
}
