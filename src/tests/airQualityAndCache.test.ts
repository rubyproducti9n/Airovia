import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchAirQualityForCity,
  InvalidLocationError,
} from '../services/airQualityService'
import { buildCoordCacheKey, cacheService, TtlCache } from '../services/cacheService'

describe('cacheService', () => {
  it('rounds coordinates into deterministic cache keys and respects TTL', () => {
    vi.useFakeTimers()
    const cache = new TtlCache(1000)
    const key = buildCoordCacheKey(28.6512, 77.2349)
    expect(key).toBe('aqi:28.65:77.23')

    cache.set(key, { aqi: 300 })
    expect(cache.get<{ aqi: number }>(key)).toEqual({ aqi: 300 })

    vi.advanceTimersByTime(1001)
    expect(cache.get(key)).toBeNull()
    vi.useRealTimers()
  })
})

describe('airQualityService', () => {
  beforeEach(() => {
    cacheService.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches Open-Meteo geocoding, AQI, and weather data and caches by rounded coords', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = input.toString()
      if (url.includes('geocoding-api')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                name: 'Delhi',
                latitude: 28.651,
                longitude: 77.231,
                country: 'India',
                admin1: 'Delhi',
              },
            ],
          }),
          { status: 200 },
        )
      }
      if (url.includes('air-quality-api')) {
        return new Response(
          JSON.stringify({
            current: {
              time: '2026-11-28T09:00',
              pm2_5: 245.4,
              pm10: 380.2,
              nitrogen_dioxide: 78.5,
              us_aqi: 342,
              european_aqi: 165,
            },
            hourly: {
              time: ['2026-11-28T09:00'],
              pm2_5: [245.4],
              pm10: [380.2],
              us_aqi: [342],
            },
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          current: {
            temperature_2m: 12.2,
            relative_humidity_2m: 81,
            wind_speed_10m: 3.4,
          },
        }),
        { status: 200 },
      )
    })

    vi.stubGlobal('fetch', fetchMock)

    const live = await fetchAirQualityForCity('Delhi')
    expect(live.isFallback).toBe(false)
    expect(live.source).toBe('live')
    expect(live.aqi).toBe(342)
    expect(live.inversionRisk).toBe('high')
    expect(live.pollutants.pm25).toBe(245.4)

    // Second call uses coordinate cache (only geocoding runs, AQI + weather are cached)
    const cached = await fetchAirQualityForCity('Delhi')
    expect(cached.source).toBe('cached')
    expect(cached.isFallback).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('falls back to curated preset with isFallback=true when network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network offline')
      }),
    )

    const fallback = await fetchAirQualityForCity('Pune')
    expect(fallback.isFallback).toBe(true)
    expect(fallback.source).toBe('offline-preset')
    expect(fallback.city).toBe('Pune')
  })

  it('rejects invalid location queries before making network requests', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchAirQualityForCity('<script>')).rejects.toThrow(InvalidLocationError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('propagates AbortError without triggering offline fallback', async () => {
    const controller = new AbortController()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort()
        throw new DOMException('Aborted', 'AbortError')
      }),
    )

    await expect(
      fetchAirQualityForCity('Delhi', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})
