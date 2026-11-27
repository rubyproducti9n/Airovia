import { ChevronDown, ChevronUp, HeartPulse, Info, Leaf } from 'lucide-react'
import { useState } from 'react'
import type { DirectImpactPlan } from '../../types/schemas'

interface DirectImpactBlockProps {
  readonly impact: DirectImpactPlan
  readonly defaultExpanded?: boolean
}

const DIFFICULTY_STYLES = {
  easy: 'border-status-good/40 bg-status-good/10 text-status-good',
  medium: 'border-status-moderate/40 bg-status-moderate/10 text-status-moderate',
  high: 'border-status-sensitive/40 bg-status-sensitive/10 text-status-sensitive',
} as const

/**
 * Expandable Direct Impact callout showing health benefit, emission benefit,
 * scientific rationale, and difficulty level for every action card.
 */
export function DirectImpactBlock({
  impact,
  defaultExpanded = true,
}: DirectImpactBlockProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  return (
    <div className="mt-3 rounded-xl border border-border-subtle bg-canvas/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent hover:text-accent-strong"
        >
          <span>Direct Impact</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${DIFFICULTY_STYLES[impact.difficulty]}`}
        >
          {impact.difficulty} effort
        </span>
      </div>

      {expanded && (
        <dl className="mt-2.5 space-y-2 text-xs">
          <div className="flex items-start gap-2">
            <HeartPulse
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-good"
              aria-hidden="true"
            />
            <div>
              <dt className="font-semibold text-ink-primary">Personal Health Benefit</dt>
              <dd className="text-ink-secondary">{impact.healthImpact}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Leaf
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <div>
              <dt className="font-semibold text-ink-primary">Community / Emission Benefit</dt>
              <dd className="text-ink-secondary">{impact.emissionImpact}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2 border-t border-border-subtle/70 pt-2">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <div>
              <dt className="font-semibold text-ink-muted">Why this works</dt>
              <dd className="text-ink-secondary">{impact.whyItWorks}</dd>
            </div>
          </div>
        </dl>
      )}
    </div>
  )
}
