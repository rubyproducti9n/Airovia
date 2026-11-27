import { Activity, CheckCircle2, CigaretteOff, Leaf } from 'lucide-react'
import { IAQ_SCIENCE_BASELINES } from '../../data/iaqBaselines'
import type { AirQualityData, CommuteMode, UserLifestyleProfile } from '../../types'
import {
  calculateInhaledPM25Reduction,
  calculateWeeklyEmissionSavings,
} from '../../utils/impactCalculator'

interface WeeklyImpactSummaryProps {
  readonly airQuality: AirQualityData
  readonly profile: UserLifestyleProfile
  readonly committedIds: ReadonlySet<string>
  readonly totalAvailableActions: number
}

/**
 * Live household/community weekly impact banner powered deterministically
 * by `impactCalculator.ts` based on committed habits.
 */
export function WeeklyImpactSummary({
  airQuality,
  profile,
  committedIds,
  totalAvailableActions,
}: WeeklyImpactSummaryProps) {
  const committedCount = committedIds.size
  const hasRoutineCommit = Array.from(committedIds).some((id) => id.startsWith('routine-'))
  const hasHackCommit = Array.from(committedIds).some((id) => id.startsWith('hack-'))
  const hasAltCommit = Array.from(committedIds).some((id) => id.startsWith('alt-'))

  const routineHours = Array.from(committedIds).filter((id) =>
    id.startsWith('routine-'),
  ).length * 3

  const hackBonusEfficiency = hasHackCommit
    ? profile.budgetTier === 'moderate' || profile.hasHepaPurifier
      ? IAQ_SCIENCE_BASELINES.filterEfficiencies.hepaRoomPurifier
      : profile.budgetTier === 'low-cost'
        ? IAQ_SCIENCE_BASELINES.filterEfficiencies.diyCorsiRosenthalBox
        : 0.42
    : hasRoutineCommit
      ? 0.35
      : 0

  const protectedHours = Math.min(24, routineHours + (hasHackCommit ? 10 : 0))
  const pm25Reduction = calculateInhaledPM25Reduction(
    airQuality.pollutants.pm25,
    protectedHours,
    hackBonusEfficiency,
    {
      householdSize: profile.householdSize,
      infiltrationFactor:
        IAQ_SCIENCE_BASELINES.infiltrationFactors[profile.homeVentilationType],
    },
  )

  const weeklyPm25AvoidedMg = Math.round((pm25Reduction.familyUgPerDay * 7) / 100) / 10
  const weeklyCigarettesAvoided =
    Math.round(pm25Reduction.avoidedCigaretteEquivalents * 7 * 10) / 10

  const targetCommute: CommuteMode =
    profile.commuteMode === 'private-car' || profile.commuteMode === 'two-wheeler'
      ? 'public-transit'
      : profile.commuteMode
  const baseWeeklyKm = Math.max(15, Math.round((profile.dailyCommuteMinutes / 60) * 24 * 5))
  const shiftedKm = hasAltCommit ? baseWeeklyKm : hasRoutineCommit ? Math.round(baseWeeklyKm * 0.35) : 0
  const commuters =
    profile.mode === 'community' ? Math.max(4, Math.round(profile.householdSize * 0.4)) : 1

  const emissions = calculateWeeklyEmissionSavings(
    shiftedKm,
    profile.commuteMode,
    targetCommute,
    commuters,
  )

  return (
    <div
      aria-live="polite"
      className="rounded-xl border border-accent/30 bg-accent/8 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink-primary">
            Your Weekly Impact Summary
          </h3>
        </div>
        <span className="font-mono text-xs text-ink-secondary">
          {committedCount} / {totalAvailableActions} habits committed
        </span>
      </div>

      {committedCount === 0 ? (
        <p className="mt-2 text-xs text-ink-secondary">
          Check off routines, indoor hacks, or swaps below to model your{' '}
          {profile.mode === 'community' ? 'community group’s' : 'family’s'} weekly PM2.5
          protection and emission savings.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border-subtle bg-canvas/80 p-3">
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Activity className="h-3.5 w-3.5 text-status-good" aria-hidden="true" />
              <span>PM2.5 Dose Avoided</span>
            </div>
            <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
              {weeklyPm25AvoidedMg} mg/week
            </p>
            <p className="text-[11px] text-ink-secondary">
              Across {profile.householdSize}{' '}
              {profile.mode === 'community' ? 'residents' : 'family members'}
            </p>
          </div>

          <div className="rounded-lg border border-border-subtle bg-canvas/80 p-3">
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <CigaretteOff className="h-3.5 w-3.5 text-status-moderate" aria-hidden="true" />
              <span>Passive Smoke Eq.</span>
            </div>
            <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
              {weeklyCigarettesAvoided} cigs/wk
            </p>
            <p className="text-[11px] text-ink-secondary">Avoided per person (Berkeley Earth)</p>
          </div>

          <div className="rounded-lg border border-border-subtle bg-canvas/80 p-3">
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Leaf className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Emissions Avoided</span>
            </div>
            <p className="mt-1 font-mono text-base font-semibold text-ink-primary">
              {emissions.weeklyCo2SavedKg} kg CO₂/wk
            </p>
            <p className="text-[11px] text-ink-secondary">
              +{emissions.weeklyNoxSavedGrams} g NOx &amp; {emissions.weeklyPm25SavedGrams} g PM2.5
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
