import { AlertTriangle, Check, Clock, Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import type { DailyRoutineItem } from '../../types/schemas'
import { DirectImpactBlock } from './DirectImpactBlock'

interface RoutineTimelineProps {
  readonly items: readonly DailyRoutineItem[]
  readonly committedIds: ReadonlySet<string>
  readonly onToggleCommit: (id: string) => void
}

function renderTimeIcon(block: DailyRoutineItem['timeBlock']) {
  const props = { className: 'h-4 w-4 text-accent', 'aria-hidden': true as const }
  switch (block) {
    case 'Morning':
      return <Sunrise {...props} />
    case 'Midday':
      return <Sun {...props} />
    case 'Evening':
      return <Sunset {...props} />
    case 'Night':
      return <Moon {...props} />
  }
}

/**
 * Chronological daily schedule (Morning, Midday, Evening, Night) with
 * peak-smog warnings, commitment toggles, and Direct Impact callouts.
 */
export function RoutineTimeline({
  items,
  committedIds,
  onToggleCommit,
}: RoutineTimelineProps) {
  return (
    <ol className="space-y-3">
      {items.map((item) => {
        const actionId = `routine-${item.timeBlock}`
        const isCommitted = committedIds.has(actionId)

        return (
          <li
            key={item.timeBlock}
            className={`rounded-xl border p-4 transition-colors ${
              isCommitted
                ? 'border-accent/50 bg-surface-elevated'
                : 'border-border-subtle bg-surface-elevated/70'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg border border-border-subtle bg-canvas p-2">
                  {renderTimeIcon(item.timeBlock)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                      {item.timeBlock}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {item.timeRange}
                    </span>
                  </div>
                  <h4 className="mt-1 text-sm font-semibold text-ink-primary">{item.title}</h4>
                </div>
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
                <span>{isCommitted ? 'Committed' : 'Commit Habit'}</span>
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">{item.guidance}</p>

            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-status-sensitive/35 bg-status-sensitive/10 px-3 py-2 text-xs text-ink-primary">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-sensitive"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-status-sensitive">Peak Smog Warning:</strong>{' '}
                {item.peakSmogWarning}
              </span>
            </div>

            <DirectImpactBlock impact={item.directImpact} />
          </li>
        )
      })}
    </ol>
  )
}
