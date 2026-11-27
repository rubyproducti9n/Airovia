import { useCallback, useEffect, useRef, useState } from 'react'
import { DELHI_SEVERE_SMOG_PRESET } from '../data/presets'
import {
  fetchAirQualityByCoords,
  fetchAirQualityForCity,
  InvalidLocationError,
  type GeocodedPlace,
} from '../services/airQualityService'
import type { AirQualityData } from '../types'

export interface UseAirQualityReturn {
  readonly airQuality: AirQualityData
  readonly selectedCity: string
  readonly isLoading: boolean
  readonly error: string | null
  readonly selectCity: (cityQuery: string) => Promise<void>
  readonly selectPlace: (place: GeocodedPlace) => Promise<void>
  readonly refresh: () => Promise<void>
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return true
  if (error instanceof Error && error.name === 'AbortError') return true
  return false
}

/**
 * React hook managing live/cached/fallback AQI telemetry with automatic
 * AbortController cancellation when switching cities rapidly.
 */
export function useAirQuality(initialCity: string = 'Delhi'): UseAirQualityReturn {
  const [airQuality, setAirQuality] = useState<AirQualityData>(DELHI_SEVERE_SMOG_PRESET)
  const [selectedCity, setSelectedCity] = useState<string>(initialCity)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const activePlaceRef = useRef<GeocodedPlace | null>(null)

  const loadCity = useCallback(async (cityQuery: string, skipCache = false) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    setError(null)
    setSelectedCity(cityQuery)

    try {
      const data = await fetchAirQualityForCity(cityQuery, {
        signal: controller.signal,
        skipCache,
      })
      if (controller.signal.aborted) return

      setAirQuality(data)
      setSelectedCity(data.city)
      activePlaceRef.current = data.coordinates
        ? { name: data.city, coordinates: data.coordinates }
        : null
    } catch (err) {
      if (isAbortError(err)) return
      if (err instanceof InvalidLocationError) {
        setError(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load air quality data.')
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }, [])

  const selectCity = useCallback(
    async (cityQuery: string) => {
      activePlaceRef.current = null
      await loadCity(cityQuery, false)
    },
    [loadCity],
  )

  const selectPlace = useCallback(async (place: GeocodedPlace) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    setError(null)
    setSelectedCity(place.name)
    activePlaceRef.current = place

    try {
      const data = await fetchAirQualityByCoords(place.coordinates, place.name, {
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      setAirQuality(data)
    } catch (err) {
      if (isAbortError(err)) return
      await loadCity(place.name, false)
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }, [loadCity])

  const refresh = useCallback(async () => {
    if (activePlaceRef.current) {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setIsLoading(true)
      setError(null)
      try {
        const data = await fetchAirQualityByCoords(
          activePlaceRef.current.coordinates,
          activePlaceRef.current.name,
          { signal: controller.signal, skipCache: true },
        )
        if (!controller.signal.aborted) {
          setAirQuality(data)
        }
      } catch (err) {
        if (!isAbortError(err)) {
          await loadCity(selectedCity, true)
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
      return
    }
    await loadCity(selectedCity, true)
  }, [loadCity, selectedCity])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        void loadCity(initialCity, false)
      }
    })
    return () => {
      cancelled = true
      abortRef.current?.abort()
    }
  }, [initialCity, loadCity])

  return {
    airQuality,
    selectedCity,
    isLoading,
    error,
    selectCity,
    selectPlace,
    refresh,
  }
}
