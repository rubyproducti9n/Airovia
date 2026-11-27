import {
  IAQ_SCIENCE_BASELINES,
  TRANSPORT_EMISSION_FACTORS,
} from '../data/iaqBaselines'
import type { AqiCategory, CommuteMode } from '../types'

/**
 * Deterministic, science-grounded environmental & health impact estimators.
 * Every helper documents its modeling assumptions explicitly so UI numbers
 * are reproducible and never hallucinated.
 */

export interface PM25ReductionOptions {
  readonly householdSize?: number
  /**
   * Fraction of outdoor PM2.5 infiltrating the baseline unmitigated space (0..1).
   * Defaults to 0.65 (typical winter urban leaky housing); pass 1.0 for outdoor mask comparisons.
   */
  readonly infiltrationFactor?: number
}

export interface PM25ReductionEstimate {
  readonly perPersonUgPerDay: number
  readonly familyUgPerDay: number
  readonly baselineDoseUgPerDay: number
  readonly mitigatedDoseUgPerDay: number
  readonly avoidedCigaretteEquivalents: number
  readonly assumptions: {
    readonly breathingRateM3PerHour: number
    readonly infiltrationFactor: number
    readonly clampedFilterEfficiency: number
    readonly clampedHours: number
  }
}

export interface WeeklyEmissionSavingsEstimate {
  readonly weeklyCo2SavedKg: number
  readonly weeklyPm25SavedGrams: number
  readonly weeklyNoxSavedGrams: number
  readonly monthlyCo2SavedKg: number
}

export interface AqiCategoryMetadata {
  readonly category: AqiCategory
  readonly label: string
  readonly accessibleLabel: string
  readonly iconName:
    | 'ShieldCheck'
    | 'CloudSun'
    | 'AlertTriangle'
    | 'ShieldAlert'
    | 'OctagonAlert'
    | 'Siren'
  readonly colorToken:
    | 'status-good'
    | 'status-moderate'
    | 'status-sensitive'
    | 'status-unhealthy'
    | 'status-very-unhealthy'
    | 'status-hazardous'
  readonly inversionRiskNote: string
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Estimates micrograms of PM2.5 inhalation avoided per person and per family per day.
 *
 * Assumptions:
 * - Adult light-activity minute ventilation = 0.50 m³/hour (12 m³/day).
 * - Unmitigated indoor PM2.5 = `outdoorPM25 * infiltrationFactor` (default 0.65).
 * - Mitigated PM2.5 = `unmitigatedConcentration * (1 - filterEfficiency)`.
 * - Berkeley Earth equivalence: 22 µg/m³ * 24h (~264 µg inhaled/day) ≈ 1 cigarette.
 */
export function calculateInhaledPM25Reduction(
  outdoorPM25: number,
  hoursProtected: number,
  filterEfficiency: number,
  options: PM25ReductionOptions = {},
): PM25ReductionEstimate {
  const safeOutdoorPm25 = Number.isFinite(outdoorPM25) ? Math.max(0, outdoorPM25) : 0
  const clampedHours = clamp(hoursProtected, 0, 24)
  const clampedEfficiency = clamp(filterEfficiency, 0, 1)
  const infiltrationFactor = clamp(
    options.infiltrationFactor ?? IAQ_SCIENCE_BASELINES.infiltrationFactors.natural,
    0,
    1,
  )
  const householdSize = Math.max(1, Math.round(options.householdSize ?? 1))
  const breathingRate = IAQ_SCIENCE_BASELINES.adultBreathingRateM3PerHour

  const baselineConcentration = safeOutdoorPm25 * infiltrationFactor
  const baselineWindowDoseUg = baselineConcentration * clampedHours * breathingRate
  const mitigatedWindowDoseUg = baselineWindowDoseUg * (1 - clampedEfficiency)
  const avoidedPerPersonUg = baselineWindowDoseUg - mitigatedWindowDoseUg

  // 24-hour reference dose assuming remaining (24 - clampedHours) are at baseline indoor concentration.
  const unprotectedHoursDoseUg = baselineConcentration * (24 - clampedHours) * breathingRate
  const baselineFullDayDoseUg = baselineWindowDoseUg + unprotectedHoursDoseUg
  const mitigatedFullDayDoseUg = mitigatedWindowDoseUg + unprotectedHoursDoseUg

  const ugPerCigaretteDay =
    IAQ_SCIENCE_BASELINES.pm25UgM3PerCigaretteDay * 24 * breathingRate

  return {
    perPersonUgPerDay: roundTo(avoidedPerPersonUg, 1),
    familyUgPerDay: roundTo(avoidedPerPersonUg * householdSize, 1),
    baselineDoseUgPerDay: roundTo(baselineFullDayDoseUg, 1),
    mitigatedDoseUgPerDay: roundTo(mitigatedFullDayDoseUg, 1),
    avoidedCigaretteEquivalents: roundTo(avoidedPerPersonUg / ugPerCigaretteDay, 2),
    assumptions: {
      breathingRateM3PerHour: breathingRate,
      infiltrationFactor,
      clampedFilterEfficiency: clampedEfficiency,
      clampedHours,
    },
  }
}

/**
 * Estimates weekly CO2 (kg), PM2.5 (grams), and NOx (grams) avoided by shifting
 * commute distance from a higher-emitting mode to a cleaner mode.
 *
 * Assumptions:
 * - `commuteKmReplaced` represents weekly round-trip km replaced per commuter.
 * - Uses urban passenger-km emission averages (`TRANSPORT_EMISSION_FACTORS`).
 * - Clamps negative deltas to 0 so upgrading to a higher-emitting mode never reports fake savings.
 */
export function calculateWeeklyEmissionSavings(
  commuteKmReplaced: number,
  transportFrom: CommuteMode,
  transportTo: CommuteMode,
  householdSize: number = 1,
): WeeklyEmissionSavingsEstimate {
  const safeKm = Number.isFinite(commuteKmReplaced) ? Math.max(0, commuteKmReplaced) : 0
  const commuters = Number.isFinite(householdSize) ? Math.max(1, Math.round(householdSize)) : 1

  const fromFactors = TRANSPORT_EMISSION_FACTORS[transportFrom]
  const toFactors = TRANSPORT_EMISSION_FACTORS[transportTo]

  const co2DeltaGPerKm = Math.max(0, fromFactors.co2GramsPerKm - toFactors.co2GramsPerKm)
  const pm25DeltaMgPerKm = Math.max(0, fromFactors.pm25MgPerKm - toFactors.pm25MgPerKm)
  const noxDeltaMgPerKm = Math.max(0, fromFactors.noxMgPerKm - toFactors.noxMgPerKm)

  const totalKm = safeKm * commuters
  const weeklyCo2SavedKg = (totalKm * co2DeltaGPerKm) / 1000
  const weeklyPm25SavedGrams = (totalKm * pm25DeltaMgPerKm) / 1000
  const weeklyNoxSavedGrams = (totalKm * noxDeltaMgPerKm) / 1000

  return {
    weeklyCo2SavedKg: roundTo(weeklyCo2SavedKg, 2),
    weeklyPm25SavedGrams: roundTo(weeklyPm25SavedGrams, 2),
    weeklyNoxSavedGrams: roundTo(weeklyNoxSavedGrams, 2),
    monthlyCo2SavedKg: roundTo(weeklyCo2SavedKg * 4.33, 1),
  }
}

/**
 * Maps a numeric US AQI value to severity category, Lucide icon name,
 * accessible status label, color-blind-safe semantic token, and winter
 * thermal inversion context note.
 */
export function getAqiCategory(aqi: number): AqiCategoryMetadata {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, Math.round(aqi)) : 0

  if (safeAqi <= 50) {
    return {
      category: 'good',
      label: 'Good',
      accessibleLabel: 'Good air quality (AQI 0–50)',
      iconName: 'ShieldCheck',
      colorToken: 'status-good',
      inversionRiskNote:
        'Boundary layer mixing is healthy; minimal winter smog trapping expected.',
    }
  }

  if (safeAqi <= 100) {
    return {
      category: 'moderate',
      label: 'Moderate',
      accessibleLabel: 'Moderate air quality (AQI 51–100)',
      iconName: 'CloudSun',
      colorToken: 'status-moderate',
      inversionRiskNote:
        'Mild early-morning surface cooling can briefly trap roadside exhaust before midday warming.',
    }
  }

  if (safeAqi <= 150) {
    return {
      category: 'sensitive',
      label: 'Sensitive Groups',
      accessibleLabel: 'Unhealthy for sensitive groups (AQI 101–150)',
      iconName: 'AlertTriangle',
      colorToken: 'status-sensitive',
      inversionRiskNote:
        'Cool, low-wind evenings create shallow inversion pockets that elevate neighborhood PM2.5.',
    }
  }

  if (safeAqi <= 200) {
    return {
      category: 'unhealthy',
      label: 'Unhealthy',
      accessibleLabel: 'Unhealthy air quality (AQI 151–200)',
      iconName: 'ShieldAlert',
      colorToken: 'status-unhealthy',
      inversionRiskNote:
        'Shallow winter mixing height slows vertical dispersion; avoid dawn and late-evening outdoor exertion.',
    }
  }

  if (safeAqi <= 300) {
    return {
      category: 'very-unhealthy',
      label: 'Very Unhealthy',
      accessibleLabel: 'Very unhealthy air quality (AQI 201–300)',
      iconName: 'OctagonAlert',
      colorToken: 'status-very-unhealthy',
      inversionRiskNote:
        'Persistent thermal inversion lid locks regional smoke and traffic aerosols close to ground level.',
    }
  }

  return {
    category: 'hazardous',
    label: 'Hazardous',
    accessibleLabel: 'Hazardous severe smog alert (AQI 301+)',
    iconName: 'Siren',
    colorToken: 'status-hazardous',
    inversionRiskNote:
      'Severe winter inversion combined with high humidity accelerates hygroscopic PM2.5 haze buildup.',
  }
}
