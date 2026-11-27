import { describe, expect, it } from 'vitest'
import { DELHI_SEVERE_SMOG_PRESET, PUNE_MODERATE_SMOG_PRESET } from '../data/presets'
import { deriveBestVentilationWindow } from '../utils/aqiHelpers'
import {
  calculateInhaledPM25Reduction,
  calculateWeeklyEmissionSavings,
  getAqiCategory,
} from '../utils/impactCalculator'

describe('impactCalculator', () => {
  it('calculates deterministic PM2.5 inhalation savings for a family', () => {
    const result = calculateInhaledPM25Reduction(200, 10, 0.8, { householdSize: 4 })
    expect(result.perPersonUgPerDay).toBe(520)
    expect(result.familyUgPerDay).toBe(2080)
    expect(result.avoidedCigaretteEquivalents).toBeGreaterThan(1.5)
  })

  it('handles zero protected hours, extreme PM2.5, and non-finite inputs safely', () => {
    const zeroHours = calculateInhaledPM25Reduction(300, 0, 0.9, { householdSize: 3 })
    expect(zeroHours.perPersonUgPerDay).toBe(0)
    expect(zeroHours.familyUgPerDay).toBe(0)
    expect(zeroHours.avoidedCigaretteEquivalents).toBe(0)

    const extremeSmog = calculateInhaledPM25Reduction(650, 24, 0.9)
    expect(extremeSmog.perPersonUgPerDay).toBeGreaterThan(4000)

    const invalidInputs = calculateInhaledPM25Reduction(Number.NaN, -10, 2)
    expect(invalidInputs.perPersonUgPerDay).toBe(0)
    expect(invalidInputs.assumptions.clampedHours).toBe(0)
    expect(invalidInputs.assumptions.clampedFilterEfficiency).toBe(1)
  })

  it('calculates weekly commute CO2, PM2.5, and NOx savings and prevents negative deltas', () => {
    const savings = calculateWeeklyEmissionSavings(50, 'private-car', 'public-transit', 2)
    expect(savings.weeklyCo2SavedKg).toBe(13.5)
    expect(savings.weeklyPm25SavedGrams).toBe(2.3)
    expect(savings.weeklyNoxSavedGrams).toBe(20.5)
    expect(savings.monthlyCo2SavedKg).toBe(58.5)

    const wfhSwap = calculateWeeklyEmissionSavings(40, 'two-wheeler', 'work-from-home', 1)
    expect(wfhSwap.weeklyCo2SavedKg).toBe(2.6)

    const reverseMode = calculateWeeklyEmissionSavings(40, 'walk-cycle', 'private-car', 2)
    expect(reverseMode.weeklyCo2SavedKg).toBe(0)
    expect(reverseMode.weeklyPm25SavedGrams).toBe(0)
  })

  it('maps standard and extreme AQI values (> 500) to accessible categories and notes', () => {
    expect(getAqiCategory(35).category).toBe('good')
    expect(getAqiCategory(85).category).toBe('moderate')
    expect(getAqiCategory(132).category).toBe('sensitive')
    expect(getAqiCategory(178).category).toBe('unhealthy')
    expect(getAqiCategory(260).category).toBe('very-unhealthy')

    const extreme = getAqiCategory(680)
    expect(extreme.category).toBe('hazardous')
    expect(extreme.iconName).toBe('Siren')
    expect(extreme.accessibleLabel).toContain('Hazardous')
    expect(extreme.inversionRiskNote.length).toBeGreaterThan(10)
  })

  it('derives best ventilation window from hourly PM2.5 curve', () => {
    const delhiWindow = deriveBestVentilationWindow(
      DELHI_SEVERE_SMOG_PRESET.hourlyTrend,
      DELHI_SEVERE_SMOG_PRESET.pollutants.pm25,
    )
    expect(delhiWindow.shouldKeepSealed).toBe(true)

    const puneWindow = deriveBestVentilationWindow(
      PUNE_MODERATE_SMOG_PRESET.hourlyTrend,
      PUNE_MODERATE_SMOG_PRESET.pollutants.pm25,
    )
    expect(puneWindow.shouldKeepSealed).toBe(false)
    expect(puneWindow.windowLabel).toContain('12:00')
  })
})
