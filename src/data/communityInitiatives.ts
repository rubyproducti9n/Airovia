import type { AirQualityData, CommunityInitiative, UserLifestyleProfile } from '../types'
import { getAqiCategory } from '../utils/aqiHelpers'
import { calculateWeeklyEmissionSavings } from '../utils/impactCalculator'

/**
 * Generates city- and AQI-tailored collective community/RWA initiatives.
 */
export function buildCommunityInitiatives(
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
): readonly CommunityInitiative[] {
  const city = airQuality.city
  const isSevere = airQuality.aqi > 200
  const commuters = Math.max(6, Math.round(profile.householdSize * 0.4))
  const carpoolSavings = calculateWeeklyEmissionSavings(
    60,
    'private-car',
    'public-transit',
    commuters,
  )

  return [
    {
      id: 'init-carpool',
      title: `${city} RWA Peak-Hour Carpool & Transit Roster`,
      neighborhood: `${city} Residential Cluster`,
      category: 'clean-commute',
      description: `Coordinate shared morning office commutes and metro shuttle runs during peak winter smog hours to cut solo car/two-wheeler trips.`,
      participantsCount: Math.max(12, Math.round(profile.householdSize * 0.55)),
      targetParticipants: Math.max(25, profile.householdSize),
      estimatedPm25ReductionNote: `~${carpoolSavings.weeklyCo2SavedKg} kg CO₂ & ${carpoolSavings.weeklyNoxSavedGrams} g NOx avoided weekly`,
      nextActionDateIso: 'Tomorrow • 07:45',
      isJoined: false,
    },
    {
      id: 'init-school-noidle',
      title: 'No-Idling School & Gate Drop-Off Zone',
      neighborhood: `${city} School & Gate Zones`,
      category: 'school-air-safety',
      description:
        'Enforce engine-off waiting at school gates and society entry booms, shielding children from concentrated tailpipe NO2 and ultrafine soot.',
      participantsCount: 19,
      targetParticipants: 30,
      estimatedPm25ReductionNote: 'Cuts localized gate-level NO2 & exhaust spikes by ~35%',
      nextActionDateIso: 'Mon–Fri • 07:30–08:45',
      isJoined: true,
    },
    {
      id: 'init-no-burning',
      title: isSevere
        ? 'Emergency Zero-Waste & Leaf Burning Watch'
        : 'Dry Leaf Composting & Anti-Burning Alert',
      neighborhood: `${city} Parks & Perimeter Lanes`,
      category: 'dust-biomass-watch',
      description:
        'Replace open dry-leaf/trash burning by security staff or sweepers with corner leaf-compost pits and instant resident reporting.',
      participantsCount: 24,
      targetParticipants: 40,
      estimatedPm25ReductionNote: 'Prevents acute neighborhood black-carbon smoke plumes',
      nextActionDateIso: 'Active Daily • 18:00–07:00',
      isJoined: false,
    },
  ]
}

/**
 * Generates a copy-ready plain-text WhatsApp / RWA notice summarizing
 * local AQI, inversion hours, and collective action impact.
 */
export function buildSocietyNoticeText(
  airQuality: AirQualityData,
  initiatives: readonly CommunityInitiative[],
  joinedIds: ReadonlySet<string>,
  profile: UserLifestyleProfile,
): string {
  const category = getAqiCategory(airQuality.aqi)
  const activeInitiatives = initiatives.filter((item) => joinedIds.has(item.id))
  const listToShare = activeInitiatives.length > 0 ? activeInitiatives : initiatives.slice(0, 2)

  const commuters = Math.max(6, Math.round(profile.householdSize * 0.4))
  const collectiveSavings = calculateWeeklyEmissionSavings(
    60,
    'private-car',
    'public-transit',
    commuters,
  )

  return [
    `*${airQuality.city} Clean Air & Winter Smog Advisory*`,
    `Current Status: ${category.label} (${airQuality.aqi} US AQI | PM2.5: ${airQuality.pollutants.pm25} µg/m³)`,
    '',
    'Key Resident Precautions:',
    '- Keep outdoor exercise and school drills indoors during morning/night inversion peaks.',
    '- Switch gate/security waiting areas to strict No-Idling zones.',
    '- Zero open burning of dry leaves, cardboard, or waste (use compost bins).',
    '',
    'Our Active Community Actions:',
    ...listToShare.map((item) => `• ${item.title} (${item.estimatedPm25ReductionNote})`),
    '',
    `Collective Weekly Potential (${commuters} shared commuters): ~${collectiveSavings.weeklyCo2SavedKg} kg CO₂ & ${collectiveSavings.weeklyPm25SavedGrams} g PM2.5 avoided.`,
    'Reply to join our carpool or clean-air volunteer roster.',
  ].join('\n')
}
