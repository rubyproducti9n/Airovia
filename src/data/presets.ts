import type { AirQualityData } from '../types'

/**
 * Curated offline fallback AQI presets used when live network requests fail
 * or the user is offline. Flagged explicitly with `isFallback: true`.
 */

export const DELHI_SEVERE_SMOG_PRESET: AirQualityData = {
  city: 'Delhi',
  stationName: 'Anand Vihar (Offline Severe Winter Smog Preset)',
  aqi: 418,
  europeanAqi: 185,
  category: 'hazardous',
  dominantPollutant: 'pm25',
  pollutants: {
    pm25: 295,
    pm10: 442,
    no2: 92,
    so2: 24,
    o3: 38,
    co: 2850,
  },
  temperatureC: 11.4,
  humidityPct: 82,
  windSpeedKmh: 3.2,
  inversionRisk: 'high',
  coordinates: {
    latitude: 28.65,
    longitude: 77.23,
    country: 'India',
    admin1: 'Delhi',
  },
  hourlyTrend: [
    { timeIso: '2026-11-28T00:00', pm25: 310, pm10: 460, usAqi: 428, europeanAqi: 192, no2: 96 },
    { timeIso: '2026-11-28T03:00', pm25: 325, pm10: 475, usAqi: 438, europeanAqi: 198, no2: 94 },
    { timeIso: '2026-11-28T06:00', pm25: 340, pm10: 490, usAqi: 448, europeanAqi: 205, no2: 102 },
    { timeIso: '2026-11-28T09:00', pm25: 295, pm10: 442, usAqi: 418, europeanAqi: 185, no2: 92 },
    { timeIso: '2026-11-28T12:00', pm25: 235, pm10: 365, usAqi: 365, europeanAqi: 160, no2: 74 },
    { timeIso: '2026-11-28T15:00', pm25: 210, pm10: 330, usAqi: 338, europeanAqi: 148, no2: 68 },
  ],
  updatedAtIso: '2026-11-28T00:00:00Z',
  source: 'offline-preset',
  isFallback: true,
  fallbackReason: 'Offline fallback preset active',
}

export const PUNE_MODERATE_SMOG_PRESET: AirQualityData = {
  city: 'Pune',
  stationName: 'Shivajinagar (Offline Moderate Winter Haze Preset)',
  aqi: 132,
  europeanAqi: 68,
  category: 'sensitive',
  dominantPollutant: 'pm25',
  pollutants: {
    pm25: 48,
    pm10: 112,
    no2: 41,
    so2: 11,
    o3: 54,
    co: 780,
  },
  temperatureC: 18.6,
  humidityPct: 61,
  windSpeedKmh: 9.4,
  inversionRisk: 'moderate',
  coordinates: {
    latitude: 18.52,
    longitude: 73.86,
    country: 'India',
    admin1: 'Maharashtra',
  },
  hourlyTrend: [
    { timeIso: '2026-11-28T00:00', pm25: 52, pm10: 118, usAqi: 141, europeanAqi: 72, no2: 44 },
    { timeIso: '2026-11-28T03:00', pm25: 56, pm10: 124, usAqi: 151, europeanAqi: 76, no2: 42 },
    { timeIso: '2026-11-28T06:00', pm25: 62, pm10: 132, usAqi: 154, europeanAqi: 80, no2: 49 },
    { timeIso: '2026-11-28T09:00', pm25: 48, pm10: 112, usAqi: 132, europeanAqi: 68, no2: 41 },
    { timeIso: '2026-11-28T12:00', pm25: 34, pm10: 84, usAqi: 97, europeanAqi: 52, no2: 28 },
    { timeIso: '2026-11-28T15:00', pm25: 31, pm10: 78, usAqi: 91, europeanAqi: 48, no2: 26 },
  ],
  updatedAtIso: '2026-11-28T00:00:00Z',
  source: 'offline-preset',
  isFallback: true,
  fallbackReason: 'Offline fallback preset active',
}

export const OFFLINE_AQI_PRESETS: readonly AirQualityData[] = [
  DELHI_SEVERE_SMOG_PRESET,
  PUNE_MODERATE_SMOG_PRESET,
]

/**
 * Selects the closest curated offline fallback preset for a city query.
 * Preserves the baseline preset data while recording why fallback was used.
 */
export function getFallbackPresetForCity(
  cityQuery: string,
  reason = 'Live air quality service unavailable; showing offline baseline preset.',
): AirQualityData {
  const normalized = cityQuery.trim().toLowerCase()
  const isPuneRegion =
    normalized.includes('pune') ||
    normalized.includes('mumbai') ||
    normalized.includes('nashik') ||
    normalized.includes('nagpur') ||
    normalized.includes('bengaluru') ||
    normalized.includes('bangalore') ||
    normalized.includes('chennai')

  const base = isPuneRegion ? PUNE_MODERATE_SMOG_PRESET : DELHI_SEVERE_SMOG_PRESET
  return {
    ...base,
    isFallback: true,
    source: 'offline-preset',
    fallbackReason: reason,
  }
}
