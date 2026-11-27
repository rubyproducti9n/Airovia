/**
 * Core domain interfaces for AirGuard.
 */

export type AqiCategory =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very-unhealthy'
  | 'hazardous'

export type DataSourceMode = 'live' | 'cached' | 'offline-preset'

export type InversionRiskLevel = 'low' | 'moderate' | 'high'

export type AssistantMode = 'family' | 'community'

export type BudgetTier = 'free' | 'low-cost' | 'moderate'

export interface PollutantBreakdown {
  readonly pm25: number
  readonly pm10: number
  readonly no2?: number
  readonly so2?: number
  readonly o3?: number
  readonly co?: number
}

export interface GeoCoordinates {
  readonly latitude: number
  readonly longitude: number
  readonly country?: string
  readonly admin1?: string
}

export interface HourlyAirQualityPoint {
  readonly timeIso: string
  readonly pm25: number
  readonly pm10: number
  readonly usAqi: number
  readonly europeanAqi?: number
  readonly no2?: number
}

export interface AirQualityData {
  readonly city: string
  readonly stationName: string
  readonly aqi: number
  readonly europeanAqi?: number
  readonly category: AqiCategory
  readonly dominantPollutant: 'pm25' | 'pm10' | 'no2' | 'o3' | 'so2' | 'co'
  readonly pollutants: PollutantBreakdown
  readonly temperatureC?: number
  readonly humidityPct?: number
  readonly windSpeedKmh?: number
  readonly inversionRisk?: InversionRiskLevel
  readonly coordinates?: GeoCoordinates
  readonly hourlyTrend?: readonly HourlyAirQualityPoint[]
  readonly updatedAtIso: string
  readonly source: DataSourceMode
  readonly isFallback: boolean
  readonly fallbackReason?: string
}

export type HouseholdSensitivity =
  | 'general'
  | 'children'
  | 'elderly'
  | 'respiratory'
  | 'cardiac'
  | 'pregnant'

export type CommuteMode =
  | 'walk-cycle'
  | 'two-wheeler'
  | 'public-transit'
  | 'private-car'
  | 'work-from-home'

export interface UserLifestyleProfile {
  readonly mode: AssistantMode
  readonly householdSize: number
  readonly sensitivities: readonly HouseholdSensitivity[]
  readonly commuteMode: CommuteMode
  readonly dailyCommuteMinutes: number
  readonly hasHepaPurifier: boolean
  readonly homeVentilationType: 'natural' | 'sealed-ac' | 'mechanical-filtered'
  readonly cookingFuel: 'electric-induction' | 'lpg-piped' | 'biomass-solid'
  readonly outdoorExerciseMinutes: number
  readonly budgetTier: BudgetTier
}

export type ActionPriority = 'critical' | 'high' | 'moderate' | 'preventive'

export type ActionCategory =
  | 'indoor-air'
  | 'commute-protection'
  | 'exposure-timing'
  | 'medical-readiness'
  | 'community-action'

export interface DirectImpact {
  readonly healthImpact: string
  readonly emissionImpact: string
  readonly whyItWorks: string
  readonly difficulty: 'easy' | 'medium' | 'high'
}

export interface ActionRecommendation {
  readonly id: string
  readonly title: string
  readonly summary: string
  readonly category: ActionCategory
  readonly priority: ActionPriority
  readonly estimatedExposureReductionPct: number
  readonly effortLevel: 'low' | 'medium' | 'high'
  readonly scientificBasis: string
  readonly steps: readonly string[]
}

export interface ImpactMetrics {
  readonly baselineDailyPm25DoseUg: number
  readonly mitigatedDailyPm25DoseUg: number
  readonly exposureReductionPct: number
  readonly avoidedCigaretteEquivalents: number
  readonly cleanAirHoursGained: number
  readonly monthlyCommunityCo2SavedKg: number
}

export type InitiativeCategory =
  | 'clean-commute'
  | 'school-air-safety'
  | 'dust-biomass-watch'
  | 'neighborhood-monitoring'

export interface CommunityInitiative {
  readonly id: string
  readonly title: string
  readonly neighborhood: string
  readonly category: InitiativeCategory
  readonly description: string
  readonly participantsCount: number
  readonly targetParticipants: number
  readonly estimatedPm25ReductionNote: string
  readonly nextActionDateIso: string
  readonly isJoined: boolean
}
