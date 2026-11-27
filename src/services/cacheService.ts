/**
 * Lightweight two-tier (in-memory + sessionStorage) TTL cache.
 * Designed for caching AQI payloads by rounded lat/lon coordinates.
 */

export const AQI_CACHE_TTL_MS = 15 * 60 * 1000
const STORAGE_PREFIX = 'airguard_cache:'

interface CacheEntry<T> {
  readonly value: T
  readonly expiresAt: number
}

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis) {
      return globalThis.sessionStorage
    }
    return null
  } catch {
    return null
  }
}

/**
 * Builds a deterministic spatial cache key by rounding coordinates to 2 decimals (~1.1 km).
 */
export function buildCoordCacheKey(latitude: number, longitude: number): string {
  const lat = Number.isFinite(latitude) ? latitude.toFixed(2) : '0.00'
  const lon = Number.isFinite(longitude) ? longitude.toFixed(2) : '0.00'
  return `aqi:${lat}:${lon}`
}

/**
 * Stores values in both fast in-memory Map and sessionStorage with per-entry TTL.
 */
export class TtlCache {
  private readonly memory = new Map<string, CacheEntry<unknown>>()
  private readonly defaultTtlMs: number

  constructor(defaultTtlMs: number = AQI_CACHE_TTL_MS) {
    this.defaultTtlMs = defaultTtlMs
  }

  /**
   * Retrieves a non-expired cached entry, checking memory first then sessionStorage.
   */
  get<T>(key: string): T | null {
    const now = Date.now()
    const memEntry = this.memory.get(key)
    if (memEntry) {
      if (memEntry.expiresAt > now) {
        return memEntry.value as T
      }
      this.memory.delete(key)
    }

    const storage = getSafeSessionStorage()
    if (!storage) return null

    try {
      const raw = storage.getItem(`${STORAGE_PREFIX}${key}`)
      if (!raw) return null
      const parsed = JSON.parse(raw) as CacheEntry<T>
      if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
        storage.removeItem(`${STORAGE_PREFIX}${key}`)
        return null
      }
      this.memory.set(key, parsed)
      return parsed.value
    } catch {
      return null
    }
  }

  /**
   * Stores a value in memory and sessionStorage for `ttlMs` milliseconds.
   */
  set<T>(key: string, value: T, ttlMs: number = this.defaultTtlMs): void {
    const safeTtl = Number.isFinite(ttlMs) ? Math.max(0, ttlMs) : this.defaultTtlMs
    if (safeTtl === 0) return

    const entry: CacheEntry<T> = {
      value,
      expiresAt: Date.now() + safeTtl,
    }
    this.memory.set(key, entry)

    const storage = getSafeSessionStorage()
    if (!storage) return

    try {
      storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(entry))
    } catch {
      // Ignore QuotaExceededError or private-browsing storage restrictions.
    }
  }

  /**
   * Removes a specific cache key from memory and sessionStorage.
   */
  delete(key: string): void {
    this.memory.delete(key)
    const storage = getSafeSessionStorage()
    if (!storage) return
    try {
      storage.removeItem(`${STORAGE_PREFIX}${key}`)
    } catch {
      // Ignore storage errors.
    }
  }

  /**
   * Clears all AirGuard cache entries from memory and sessionStorage.
   */
  clear(): void {
    this.memory.clear()
    const storage = getSafeSessionStorage()
    if (!storage) return

    try {
      const keysToRemove: string[] = []
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i)
        if (key?.startsWith(STORAGE_PREFIX)) {
          keysToRemove.push(key)
        }
      }
      for (const key of keysToRemove) {
        storage.removeItem(key)
      }
    } catch {
      // Ignore storage errors.
    }
  }
}

export const cacheService = new TtlCache(AQI_CACHE_TTL_MS)
