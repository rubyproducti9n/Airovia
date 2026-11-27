import { Check, Lightbulb, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { BudgetTier } from '../../types'
import type { IndoorAirHack } from '../../types/schemas'
import { DirectImpactBlock } from './DirectImpactBlock'

interface IndoorHacksPanelProps {
  readonly hacks: readonly IndoorAirHack[]
  readonly committedIds: ReadonlySet<string>
  readonly onToggleCommit: (id: string) => void
}

const FILTER_OPTIONS: readonly {
  readonly id: 'all' | BudgetTier
  readonly label: string
}[] = [
  { id: 'all', label: 'All Budgets' },
  { id: 'free', label: 'Free' },
  { id: 'low-cost', label: 'DIY Low-Cost' },
  { id: 'moderate', label: 'Device' },
]

const COST_BADGES: Record<BudgetTier, string> = {
  free: 'Free',
  'low-cost': 'DIY Low-Cost',
  moderate: 'Device',
}

/**
 * Budget-filterable Indoor Air Quality hacks with step-by-step guidance,
 * Smog Myth vs. Fact callout, and Direct Impact blocks.
 */
export function IndoorHacksPanel({
  hacks,
  committedIds,
  onToggleCommit,
}: IndoorHacksPanelProps) {
  const [filter, setFilter] = useState<'all' | BudgetTier>('all')

  const filteredHacks =
    filter === 'all' ? hacks : hacks.filter((hack) => hack.costTier === filter)

  const primaryMyth =
    hacks.find((h) => Boolean(h.mythBusted))?.mythBusted ??
    'Myth busted: Indoor plants alone remove negligible PM2.5 during severe smog; sealed rooms + HEPA or DIY MERV-13 box-fan filtration are over 50x more effective.'

  return (
    <div className="space-y-4">
      {/* Smog Myth vs Fact callout */}
      <div className="flex items-start gap-3 rounded-xl border border-status-moderate/40 bg-status-moderate/10 p-3.5">
        <Lightbulb
          className="mt-0.5 h-4 w-4 shrink-0 text-status-moderate"
          aria-hidden="true"
        />
        <div className="text-xs">
          <p className="font-semibold text-status-moderate">Smog Myth vs. Fact</p>
          <p className="mt-0.5 text-ink-primary">{primaryMyth}</p>
        </div>
      </div>

      {/* Budget Filter Pills */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter hacks by budget">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(opt.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border-subtle bg-canvas text-ink-secondary hover:border-border-strong hover:text-ink-primary'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {filteredHacks.length === 0 ? (
        <p className="rounded-xl border border-border-subtle bg-surface-elevated p-4 text-xs text-ink-secondary">
          No hacks match this budget filter. Select &ldquo;All Budgets&rdquo; to view all options.
        </p>
      ) : (
        <div className="space-y-3">
          {filteredHacks.map((hack) => {
            const actionId = `hack-${hack.id}`
            const isCommitted = committedIds.has(actionId)

            return (
              <article
                key={hack.id}
                className={`rounded-xl border p-4 transition-colors ${
                  isCommitted
                    ? 'border-accent/50 bg-surface-elevated'
                    : 'border-border-subtle bg-surface-elevated/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                        <Sparkles className="h-3 w-3 text-accent" aria-hidden="true" />
                        {COST_BADGES[hack.costTier]}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-sm font-semibold text-ink-primary">{hack.title}</h4>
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
                    <span>{isCommitted ? 'Committed' : 'Commit Hack'}</span>
                  </button>
                </div>

                <p className="mt-2 text-xs text-ink-secondary">{hack.summary}</p>

                <ol className="mt-2.5 list-inside list-decimal space-y-1 text-xs text-ink-primary">
                  {hack.steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>

                <DirectImpactBlock impact={hack.directImpact} />
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
