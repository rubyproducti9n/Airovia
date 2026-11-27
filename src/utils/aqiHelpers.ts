import type {
  HourlyAirQualityPoint,
  InversionRiskLevel,
  PollutantBreakdown,
} from '../types'

export { getAqiCategory, type AqiCategoryMetadata } from './impactCalculator'

export interface VentilationWindowRecommendation {
  readonly windowLabel: string
  readonly averagePm25: number
  readonly guidance: string
  readonly shouldKeepSealed: boolean
}

/**
 * Derives the lowest-PM2.5 2-hour ventilation window from 24h Open-Meteo hourly data.
 * Advises keeping windows sealed when even the cleanest window exceeds 120 µg/m³.
 */
export function deriveBestVentilationWindow(
  hourlyTrend: readonly HourlyAirQualityPoint[] | undefined,
  fallbackPm25: number,
): VentilationWindowRecommendation {
  if (!hourlyTrend || hourlyTrend.length === 0) {
    const keepSealed = fallbackPm25 > 120
    return {
      windowLabel: keepSealed ? 'Keep Sealed (All Day)' : '13:00 – 15:00',
      averagePm25: Math.round(fallbackPm25),
      guidance: keepSealed
        ? 'Ambient PM2.5 remains severe; avoid opening windows and use internal filtration.'
        : 'Typical midday thermal mixing window offers lower particulate levels.',
      shouldKeepSealed: keepSealed,
    }
  }

  let bestStartIndex = 0
  let bestSum = Number.POSITIVE_INFINITY

  if (hourlyTrend.length === 1) {
    bestSum = hourlyTrend[0]!.pm25
  } else {
    for (let i = 0; i < hourlyTrend.length - 1; i += 1) {
      const pairSum = hourlyTrend[i]!.pm25 + hourlyTrend[i + 1]!.pm25
      if (pairSum < bestSum) {
        bestSum = pairSum
        bestStartIndex = i
      }
    }
  }

  const startPoint = hourlyTrend[bestStartIndex]!
  const endPoint = hourlyTrend[Math.min(bestStartIndex + 1, hourlyTrend.length - 1)]!
  const avgPm25 =
    hourlyTrend.length === 1
      ? Math.round(startPoint.pm25)
      : Math.round((startPoint.pm25 + endPoint.pm25) / 2)

  const formatHour = (iso: string): string => {
    const match = /T(\d{2}:\d{2})/.exec(iso)
    return match?.[1] ?? iso.slice(11, 16)
  }

  const startHour = formatHour(startPoint.timeIso)
  const endHourNum = Number(formatHour(endPoint.timeIso).slice(0, 2))
  const endHour = Number.isFinite(endHourNum)
    ? `${((endHourNum + 1) % 24).toString().padStart(2, '0')}:00`
    : formatHour(endPoint.timeIso)

  const shouldKeepSealed = avgPm25 > 120
  return {
    windowLabel: shouldKeepSealed
      ? `Avoid Opening (Lowest ${startHour}–${endHour})`
      : `${startHour} – ${endHour}`,
    averagePm25: avgPm25,
    guidance: shouldKeepSealed
      ? `Even the cleanest window averages ${avgPm25} µg/m³ PM2.5; keep rooms sealed.`
      : `Lowest hourly PM2.5 (~${avgPm25} µg/m³); safe for a brief 15-min CO2 flush.`,
    shouldKeepSealed,
  }
}

/**
 * Assesses winter smog-trapping thermal inversion risk using surface weather context.
 * Calm winds (< 6 km/h), cool temperatures (< 16°C), and high humidity (> 75%)
 * strongly favor persistent ground-level particulate accumulation.
 */
export function assessInversionRisk(
  temperatureC?: number,
  windSpeedKmh?: number,
  humidityPct?: number,
): InversionRiskLevel {
  let score = 0

  if (typeof windSpeedKmh === 'number' && Number.isFinite(windSpeedKmh)) {
    if (windSpeedKmh < 5) score += 2
    else if (windSpeedKmh < 10) score += 1
  }

  if (typeof temperatureC === 'number' && Number.isFinite(temperatureC)) {
    if (temperatureC <= 14) score += 2
    else if (temperatureC <= 20) score += 1
  }

  if (typeof humidityPct === 'number' && Number.isFinite(humidityPct)) {
    if (humidityPct >= 75) score += 1
  }

  if (score >= 4) return 'high'
  if (score >= 2) return 'moderate'
  return 'low'
}

/**
 * Identifies the primary pollutant driving health risk based on WHO 24-hour guideline ratios.
 */
export function determineDominantPollutant(
  pollutants: PollutantBreakdown,
): 'pm25' | 'pm10' | 'no2' | 'o3' | 'so2' | 'co' {
  const candidates: Array<{
    key: 'pm25' | 'pm10' | 'no2' | 'o3' | 'so2' | 'co'
    ratio: number
  }> = [
    { key: 'pm25', ratio: pollutants.pm25 / 15 },
    { key: 'pm10', ratio: pollutants.pm10 / 45 },
    { key: 'no2', ratio: (pollutants.no2 ?? 0) / 25 },
    { key: 'o3', ratio: (pollutants.o3 ?? 0) / 100 },
    { key: 'so2', ratio: (pollutants.so2 ?? 0) / 40 },
    { key: 'co', ratio: (pollutants.co ?? 0) / 4000 },
  ]

  let best = candidates[0]!
  for (const candidate of candidates) {
    if (candidate.ratio > best.ratio) {
      best = candidate
    }
  }
  return best.key
}
