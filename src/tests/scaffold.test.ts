import { describe, expect, it } from 'vitest'
import type { AirQualityData } from '../types'

describe('Project scaffold', () => {
  it('supports strict domain types', () => {
    const sample: AirQualityData = {
      city: 'Delhi',
      stationName: 'Anand Vihar',
      aqi: 412,
      category: 'hazardous',
      dominantPollutant: 'pm25',
      pollutants: { pm25: 298, pm10: 445 },
      updatedAtIso: '2026-11-28T00:00:00Z',
      source: 'offline-preset',
      isFallback: true,
    }
    expect(sample.aqi).toBeGreaterThan(300)
  })
})
