/**
 * Verified winter Indoor Air Quality (IAQ) and exposure science baselines.
 *
 * Sources & modeling assumptions:
 * - Adult resting/light-activity inhalation rate: ~0.50 m³/hr (~12 m³/day)
 *   per US EPA Exposure Factors Handbook & WHO indoor air guidelines.
 * - Typical urban winter indoor-to-outdoor PM2.5 infiltration factor:
 *   0.65 for naturally ventilated / leaky masonry housing (range 0.55–0.75).
 * - Berkeley Earth equivalence: ~22 µg/m³ of PM2.5 over 24 hours ≈ 1 cigarette
 *   (approx. 264 µg inhaled/day at 12 m³/day).
 */

export const IAQ_SCIENCE_BASELINES = {
  /** WHO 2021 24-hour mean PM2.5 guideline (µg/m³). */
  who24hPm25GuidelineUgM3: 15,
  /** India NAAQS 24-hour PM2.5 standard (µg/m³). */
  indiaNaaqs24hPm25UgM3: 60,
  /** Average adult light-activity breathing volume (m³/hour). */
  adultBreathingRateM3PerHour: 0.5,
  /** Berkeley Earth rule-of-thumb: 22 µg/m³ * 24h ≈ 1 cigarette. */
  pm25UgM3PerCigaretteDay: 22,
  /** Default indoor infiltration factor by building ventilation profile. */
  infiltrationFactors: {
    natural: 0.65,
    'sealed-ac': 0.42,
    'mechanical-filtered': 0.2,
  },
  /** Realistic effective PM2.5 reduction efficiency in lived-in settings (0..1). */
  filterEfficiencies: {
    hepaRoomPurifier: 0.82,
    diyCorsiRosenthalBox: 0.72,
    wellFittedN95Mask: 0.9,
    surgicalMask: 0.45,
    clothMask: 0.18,
  },
  /** Typical indoor cooking PM2.5 contribution (µg/m³ during active cooking). */
  cookingPm25SpikesUgM3: {
    'electric-induction': 12,
    'lpg-piped': 45,
    'biomass-solid': 320,
  },
} as const

/**
 * Per-passenger-km urban transport emission factors (ARAI / ICCT / DEFRA aligned averages).
 * PM2.5 includes exhaust + brake/tire wear + resuspended road dust where applicable.
 */
export const TRANSPORT_EMISSION_FACTORS = {
  'private-car': {
    co2GramsPerKm: 170,
    pm25MgPerKm: 28,
    noxMgPerKm: 240,
  },
  'two-wheeler': {
    co2GramsPerKm: 65,
    pm25MgPerKm: 22,
    noxMgPerKm: 140,
  },
  'public-transit': {
    co2GramsPerKm: 35,
    pm25MgPerKm: 5,
    noxMgPerKm: 35,
  },
  'walk-cycle': {
    co2GramsPerKm: 0,
    pm25MgPerKm: 0,
    noxMgPerKm: 0,
  },
  'work-from-home': {
    co2GramsPerKm: 0,
    pm25MgPerKm: 0,
    noxMgPerKm: 0,
  },
} as const
