import { Building2, Check, Copy, Flame, School, Share2, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  buildCommunityInitiatives,
  buildSocietyNoticeText,
} from '../../data/communityInitiatives'
import type {
  AirQualityData,
  CommunityInitiative,
  UserLifestyleProfile,
} from '../../types'

interface CommunityHubProps {
  readonly airQuality: AirQualityData
  readonly profile: UserLifestyleProfile
}

function renderInitiativeIcon(category: CommunityInitiative['category']) {
  const props = { className: 'h-4 w-4 text-accent', 'aria-hidden': true as const }
  switch (category) {
    case 'clean-commute':
      return <Users {...props} />
    case 'school-air-safety':
      return <School {...props} />
    case 'dust-biomass-watch':
      return <Flame {...props} />
    case 'neighborhood-monitoring':
      return <Building2 {...props} />
  }
}

/**
 * Community / RWA collective action hub displayed when Community Mode is active.
 * Surfaces city-specific initiatives and a copyable WhatsApp / Society Notice.
 */
export function CommunityHub({ airQuality, profile }: CommunityHubProps) {
  const initiatives = useMemo(
    () => buildCommunityInitiatives(airQuality, profile),
    [airQuality, profile],
  )

  const [joinedIds, setJoinedIds] = useState<ReadonlySet<string>>(
    () => new Set(initiatives.filter((i) => i.isJoined).map((i) => i.id)),
  )
  const [copied, setCopied] = useState(false)

  const toggleJoin = (id: string) => {
    setJoinedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const noticeText = useMemo(
    () => buildSocietyNoticeText(airQuality, initiatives, joinedIds, profile),
    [airQuality, initiatives, joinedIds, profile],
  )

  const handleCopyNotice = async () => {
    try {
      await navigator.clipboard.writeText(noticeText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-labelledby="community-hub-heading"
      className="rounded-2xl border border-accent/35 bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Community / RWA Action Hub
          </span>
          <h2 id="community-hub-heading" className="mt-1 text-lg font-semibold text-ink-primary">
            Collective Initiatives for {airQuality.city}
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Coordinate {profile.householdSize} neighbors to cut local tailpipe, dust, and open-burning emissions.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {initiatives.map((item) => {
          const isJoined = joinedIds.has(item.id)
          const count =
            item.participantsCount +
            (isJoined && !item.isJoined ? 1 : !isJoined && item.isJoined ? -1 : 0)

          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                isJoined
                  ? 'border-accent/50 bg-surface-elevated'
                  : 'border-border-subtle bg-surface-elevated/70'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="rounded-lg border border-border-subtle bg-canvas p-1.5">
                    {renderInitiativeIcon(item.category)}
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {count}/{item.targetParticipants} joined
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-ink-primary">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {item.description}
                </p>
              </div>

              <div className="mt-3 space-y-2.5 border-t border-border-subtle pt-3">
                <p className="text-[11px] font-medium text-status-good">
                  {item.estimatedPm25ReductionNote}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-ink-muted">{item.nextActionDateIso}</span>
                  <button
                    type="button"
                    aria-pressed={isJoined}
                    onClick={() => toggleJoin(item.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      isJoined
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-border-strong bg-canvas text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>{isJoined ? 'Joined' : 'Join'}</span>
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Copyable WhatsApp / Society Notice Generator */}
      <div className="mt-5 rounded-xl border border-border-subtle bg-canvas/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-primary">
              WhatsApp / Society Notice Generator
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleCopyNotice()
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-strong"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied Notice</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Notice</span>
              </>
            )}
          </button>
        </div>

        <pre className="mt-3 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-surface p-3 font-sans text-xs leading-relaxed text-ink-secondary">
          {noticeText}
        </pre>
      </div>
    </section>
  )
}
