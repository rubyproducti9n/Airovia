import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCoordCacheKey, TtlCache } from '../services/cacheService'

function createSessionStorageMock(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key)
    },
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('cacheService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('sessionStorage', createSessionStorageMock())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('builds coordinate-rounded keys for spatial caching', () => {
    expect(buildCoordCacheKey(28.6512, 77.2349)).toBe('aqi:28.65:77.23')
    expect(buildCoordCacheKey(28.6549, 77.2301)).toBe('aqi:28.65:77.23')
  })

  it('returns cache hits before TTL and expires entries cleanly afterward', () => {
    const cache = new TtlCache(5000)
    cache.set('aqi:28.65:77.23', { aqi: 418 })

    expect(cache.get<{ aqi: number }>('aqi:28.65:77.23')).toEqual({ aqi: 418 })

    vi.advanceTimersByTime(4999)
    expect(cache.get<{ aqi: number }>('aqi:28.65:77.23')).toEqual({ aqi: 418 })

    vi.advanceTimersByTime(2)
    expect(cache.get<{ aqi: number }>('aqi:28.65:77.23')).toBeNull()
  })

  it('restores non-expired entries from sessionStorage across fresh cache instances', () => {
    const firstInstance = new TtlCache(5000)
    firstInstance.set('plan:delhi', { headline: 'Keep sealed' })

    const secondInstance = new TtlCache(5000)
    expect(secondInstance.get<{ headline: string }>('plan:delhi')).toEqual({
      headline: 'Keep sealed',
    })

    secondInstance.delete('plan:delhi')
    expect(secondInstance.get('plan:delhi')).toBeNull()
  })

  it('clears all AirGuard entries from memory and sessionStorage', () => {
    const cache = new TtlCache(5000)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.clear()

    expect(cache.get('a')).toBeNull()
    expect(cache.get('b')).toBeNull()
  })
})
