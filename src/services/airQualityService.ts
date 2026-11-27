import { z } from 'zod'
import { getFallbackPresetForCity } from '../data/presets'
import type {
  AirQualityData,
  GeoCoordinates,
  HourlyAirQualityPoint,
  PollutantBreakdown,
} from '../types'
import {
  assessInversionRisk,
  determineDominantPollutant,
  getAqiCategory,
} from '../utils/aqiHelpers'
import { validateLocationQuery } from '../utils/sanitize'
import { AQI_CACHE_TTL_MS, buildCoordCacheKey, cacheService } from './cacheService'

const GEOCODING_API_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const AIR_QUALITY_API_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const WEATHER_API_URL = 'https://api.open-meteo.com/v1/forecast'

const GeocodingResultSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
})

const OpenMeteoAirQualitySchema = z.object({
  current: z.object({
    time: z.string(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
    nitrogen_dioxide: z.number().nullable().optional(),
    ozone: z.number().nullable().optional(),
    sulphur_dioxide: z.number().nullable().optional(),
    carbon_monoxide: z.number().nullable().optional(),
    us_aqi: z.number().nullable().optional(),
    european_aqi: z.number().nullable().optional(),
  }),
  hourly: z
    .object({
      time: z.array(z.string()),
      pm2_5: z.array(z.number().nullable()).optional(),
      pm10: z.array(z.number().nullable()).optional(),
      us_aqi: z.array(z.number().nullable()).optional(),
      european_aqi: z.array(z.number().nullable()).optional(),
      nitrogen_dioxide: z.array(z.number().nullable()).optional(),
    })
    .optional(),
})

const OpenMeteoWeatherSchema = z.object({
  current: z.object({
    temperature_2m: z.number().nullable().optional(),
    relative_humidity_2m: z.number().nullable().optional(),
    wind_speed_10m: z.number().nullable().optional(),
  }),
})

export interface GeocodedPlace {
  readonly name: string
  readonly coordinates: GeoCoordinates
}

export class InvalidLocationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidLocationError'
  }
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  if (error instanceof DOMException && error.name === 'AbortError') return true
  if (error instanceof Error && error.name === 'AbortError') return true
  return false
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`)
  }
  return response.json()
}

/**
 * Resolves a validated place name to geographic coordinates via Open-Meteo Geocoding API.
 * Throws `InvalidLocationError` for invalid queries and rethrows `AbortError` when cancelled.
 */
export async function geocodeCity(
  cityQuery: string,
  signal?: AbortSignal,
): Promise<GeocodedPlace> {
  const validation = validateLocationQuery(cityQuery)
  if (!validation.valid) {
    throw new InvalidLocationError(validation.error ?? 'Invalid location query.')
  }

  const params = new URLSearchParams({
    name: validation.sanitized,
    count: '1',
    language: 'en',
    format: 'json',
  })

  const raw = await fetchJson(`${GEOCODING_API_URL}?${params.toString()}`, signal)
  const parsed = GeocodingResultSchema.parse(raw)
  const topMatch = parsed.results?.[0]

  if (!topMatch) {
    throw new Error(`No matching location found for "${validation.sanitized}".`)
  }

  return {
    name: topMatch.name,
    coordinates: {
      latitude: topMatch.latitude,
      longitude: topMatch.longitude,
      country: topMatch.country,
      admin1: topMatch.admin1,
    },
  }
}

/**
 * Searches up to 5 city autocomplete suggestions via Open-Meteo Geocoding API.
 * Returns an empty list on short/invalid queries or network failures; propagates AbortError.
 */
export async function searchCitySuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<readonly GeocodedPlace[]> {
  const validation = validateLocationQuery(query)
  if (!validation.valid) {
    return []
  }

  const params = new URLSearchParams({
    name: validation.sanitized,
    count: '5',
    language: 'en',
    format: 'json',
  })

  try {
    const raw = await fetchJson(`${GEOCODING_API_URL}?${params.toString()}`, signal)
    const parsed = GeocodingResultSchema.parse(raw)
    return (parsed.results ?? []).map((item) => ({
      name: item.name,
      coordinates: {
        latitude: item.latitude,
        longitude: item.longitude,
        country: item.country,
        admin1: item.admin1,
      },
    }))
  } catch (error) {
    if (isAbortError(error, signal)) {
      throw error
    }
    return []
  }
}

function buildHourlyTrend(
  hourly: z.infer<typeof OpenMeteoAirQualitySchema>['hourly'],
): readonly HourlyAirQualityPoint[] | undefined {
  if (!hourly || hourly.time.length === 0) return undefined

  const limit = Math.min(24, hourly.time.length)
  const points: HourlyAirQualityPoint[] = []

  for (let i = 0; i < limit; i += 1) {
    const timeIso = hourly.time[i]
    if (!timeIso) continue
    const pm25 = hourly.pm2_5?.[i] ?? 0
    const pm10 = hourly.pm10?.[i] ?? 0
    const usAqi = hourly.us_aqi?.[i] ?? 0
    const europeanAqi = hourly.european_aqi?.[i] ?? undefined
    const no2 = hourly.nitrogen_dioxide?.[i] ?? undefined

    points.push({
      timeIso,
      pm25: Math.round(pm25 * 10) / 10,
      pm10: Math.round(pm10 * 10) / 10,
      usAqi: Math.round(usAqi),
      europeanAqi: typeof europeanAqi === 'number' ? Math.round(europeanAqi) : undefined,
      no2: typeof no2 === 'number' ? Math.round(no2 * 10) / 10 : undefined,
    })
  }

  return points
}

/**
 * Fetches live AQI + weather smog-trapping context for a coordinate pair,
 * using a 15-minute coordinate-rounded cache when available.
 */
export async function fetchAirQualityByCoords(
  coordinates: GeoCoordinates,
  cityLabel: string,
  options: { readonly signal?: AbortSignal; readonly skipCache?: boolean } = {},
): Promise<AirQualityData> {
  const { signal, skipCache = false } = options
  const cacheKey = buildCoordCacheKey(coordinates.latitude, coordinates.longitude)

  if (!skipCache) {
    const cached = cacheService.get<AirQualityData>(cacheKey)
    if (cached) {
      return {
        ...cached,
        city: cityLabel || cached.city,
        source: 'cached',
        isFallback: false,
      }
    }
  }

  const aqParams = new URLSearchParams({
    latitude: coordinates.latitude.toString(),
    longitude: coordinates.longitude.toString(),
    current:
      'pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,us_aqi,european_aqi',
    hourly: 'pm2_5,pm10,us_aqi,european_aqi,nitrogen_dioxide',
    timezone: 'auto',
    forecast_days: '1',
  })

  const weatherParams = new URLSearchParams({
    latitude: coordinates.latitude.toString(),
    longitude: coordinates.longitude.toString(),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m',
    timezone: 'auto',
  })

  const [aqSettled, weatherSettled] = await Promise.allSettled([
    fetchJson(`${AIR_QUALITY_API_URL}?${aqParams.toString()}`, signal),
    fetchJson(`${WEATHER_API_URL}?${weatherParams.toString()}`, signal),
  ])

  if (aqSettled.status === 'rejected') {
    if (isAbortError(aqSettled.reason, signal)) {
      throw aqSettled.reason
    }
    throw aqSettled.reason instanceof Error
      ? aqSettled.reason
      : new Error('Failed to fetch Open-Meteo Air Quality data.')
  }

  const aqParsed = OpenMeteoAirQualitySchema.parse(aqSettled.value)
  const current = aqParsed.current

  let temperatureC: number | undefined
  let humidityPct: number | undefined
  let windSpeedKmh: number | undefined

  if (weatherSettled.status === 'fulfilled') {
    const weatherParsed = OpenMeteoWeatherSchema.safeParse(weatherSettled.value)
    if (weatherParsed.success) {
      temperatureC = weatherParsed.data.current.temperature_2m ?? undefined
      humidityPct = weatherParsed.data.current.relative_humidity_2m ?? undefined
      windSpeedKmh = weatherParsed.data.current.wind_speed_10m ?? undefined
    }
  }

  const pollutants: PollutantBreakdown = {
    pm25: Math.round((current.pm2_5 ?? 0) * 10) / 10,
    pm10: Math.round((current.pm10 ?? 0) * 10) / 10,
    no2:
      typeof current.nitrogen_dioxide === 'number'
        ? Math.round(current.nitrogen_dioxide * 10) / 10
        : undefined,
    o3:
      typeof current.ozone === 'number'
        ? Math.round(current.ozone * 10) / 10
        : undefined,
    so2:
      typeof current.sulphur_dioxide === 'number'
        ? Math.round(current.sulphur_dioxide * 10) / 10
        : undefined,
    co:
      typeof current.carbon_monoxide === 'number'
        ? Math.round(current.carbon_monoxide)
        : undefined,
  }

  const usAqi = Math.round(current.us_aqi ?? 0)
  const europeanAqi =
    typeof current.european_aqi === 'number'
      ? Math.round(current.european_aqi)
      : undefined
  const categoryMeta = getAqiCategory(usAqi)
  const stationParts = [cityLabel, coordinates.admin1, coordinates.country].filter(Boolean)

  const result: AirQualityData = {
    city: cityLabel,
    stationName: stationParts.join(', '),
    aqi: usAqi,
    europeanAqi,
    category: categoryMeta.category,
    dominantPollutant: determineDominantPollutant(pollutants),
    pollutants,
    temperatureC,
    humidityPct,
    windSpeedKmh,
    inversionRisk: assessInversionRisk(temperatureC, windSpeedKmh, humidityPct),
    coordinates,
    hourlyTrend: buildHourlyTrend(aqParsed.hourly),
    updatedAtIso: current.time,
    source: 'live',
    isFallback: false,
  }

  cacheService.set(cacheKey, result, AQI_CACHE_TTL_MS)
  return result
}

/**
 * Fetches live AQI for a city query, automatically falling back to curated
 * offline presets (`isFallback: true`) if geocoding or network requests fail.
 * Re-throws `AbortError` when cancelled and `InvalidLocationError` for bad input.
 */
export async function fetchAirQualityForCity(
  cityQuery: string,
  options: { readonly signal?: AbortSignal; readonly skipCache?: boolean } = {},
): Promise<AirQualityData> {
  const { signal, skipCache = false } = options
  const validation = validateLocationQuery(cityQuery)
  if (!validation.valid) {
    throw new InvalidLocationError(validation.error ?? 'Invalid location query.')
  }

  try {
    const place = await geocodeCity(validation.sanitized, signal)
    return await fetchAirQualityByCoords(place.coordinates, place.name, {
      signal,
      skipCache,
    })
  } catch (error) {
    if (error instanceof InvalidLocationError || isAbortError(error, signal)) {
      throw error
    }
    const reason =
      error instanceof Error
        ? `Live AQI lookup failed (${error.message}); showing offline baseline.`
        : 'Live AQI lookup failed; showing offline baseline.'
    return getFallbackPresetForCity(validation.sanitized, reason)
  }
}
