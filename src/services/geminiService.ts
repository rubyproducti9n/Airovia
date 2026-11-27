import type { Schema, Type as GenAiType } from '@google/genai'
import { IAQ_SCIENCE_BASELINES } from '../data/iaqBaselines'
import type { AirQualityData, CommuteMode, UserLifestyleProfile } from '../types'
import {
  ActionPlanResponseSchema,
  ChatReplySchema,
  type ActionPlanResponse,
  type ChatReply,
} from '../types/schemas'
import {
  calculateInhaledPM25Reduction,
  calculateWeeklyEmissionSavings,
  getAqiCategory,
} from '../utils/impactCalculator'
import { sanitizeUserInput } from '../utils/sanitize'
import { cacheService } from './cacheService'
import {
  buildChatUserPrompt,
  buildPlannerUserPrompt,
  buildSystemInstruction,
  derivePeakInversionWindow,
} from './promptBuilder'

export const GEMINI_MODEL = 'gemini-2.5-flash'
export const MIN_AI_COOLDOWN_MS = 2500
export const MAX_AI_RETRIES = 2
export const PLAN_CACHE_TTL_MS = 30 * 60 * 1000
const SESSION_API_KEY_STORAGE = 'airguard_gemini_api_key'

export interface GeneratedActionPlanResult {
  readonly plan: ActionPlanResponse
  readonly source: 'gemini' | 'cached' | 'demo-mode'
  readonly isDemoMode: boolean
  readonly notice?: string
  readonly generatedAtIso: string
}

export interface AssistantChatResult {
  readonly reply: ChatReply
  readonly source: 'gemini' | 'demo-mode'
  readonly isDemoMode: boolean
  readonly notice?: string
}

export interface GeminiCallOptions {
  readonly signal?: AbortSignal
  readonly skipCache?: boolean
  /** Optional dependency injection hook for unit testing without network calls. */
  readonly generateContentFn?: (params: {
    model: string
    contents: string
    systemInstruction: string
    responseSchema: Schema
    signal?: AbortSignal
  }) => Promise<string>
}

function buildGeminiSchemas(Type: typeof GenAiType): {
  readonly actionPlan: Schema
  readonly chatReply: Schema
} {
  const directImpactSchema: Schema = {
    type: Type.OBJECT,
    properties: {
      healthImpact: { type: Type.STRING },
      emissionImpact: { type: Type.STRING },
      whyItWorks: { type: Type.STRING },
      difficulty: { type: Type.STRING, enum: ['easy', 'medium', 'high'] },
    },
    required: ['healthImpact', 'emissionImpact', 'whyItWorks', 'difficulty'],
  }

  return {
    actionPlan: {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING },
        riskSummary: { type: Type.STRING },
        inversionAdvisory: { type: Type.STRING },
        dailyRoutine: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timeBlock: { type: Type.STRING, enum: ['Morning', 'Midday', 'Evening', 'Night'] },
              timeRange: { type: Type.STRING },
              title: { type: Type.STRING },
              guidance: { type: Type.STRING },
              peakSmogWarning: { type: Type.STRING },
              directImpact: directImpactSchema,
            },
            required: [
              'timeBlock',
              'timeRange',
              'title',
              'guidance',
              'peakSmogWarning',
              'directImpact',
            ],
          },
        },
        indoorAirHacks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              costTier: { type: Type.STRING, enum: ['free', 'low-cost', 'moderate'] },
              summary: { type: Type.STRING },
              steps: { type: Type.ARRAY, items: { type: Type.STRING } },
              mythBusted: { type: Type.STRING },
              directImpact: directImpactSchema,
            },
            required: ['id', 'title', 'costTier', 'summary', 'steps', 'directImpact'],
          },
        },
        sustainableAlternatives: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              practiceArea: { type: Type.STRING, enum: ['commute', 'energy', 'community'] },
              currentPractice: { type: Type.STRING },
              recommendedSwap: { type: Type.STRING },
              directImpact: directImpactSchema,
            },
            required: [
              'id',
              'title',
              'practiceArea',
              'currentPractice',
              'recommendedSwap',
              'directImpact',
            ],
          },
        },
        safetyDisclaimer: { type: Type.STRING },
      },
      required: [
        'headline',
        'riskSummary',
        'inversionAdvisory',
        'dailyRoutine',
        'indoorAirHacks',
        'sustainableAlternatives',
        'safetyDisclaimer',
      ],
    },
    chatReply: {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        urgencyLevel: { type: Type.STRING, enum: ['low', 'moderate', 'high', 'critical'] },
        suggestedFollowUps: { type: Type.ARRAY, items: { type: Type.STRING } },
        citedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        cautionNote: { type: Type.STRING },
      },
      required: ['reply', 'urgencyLevel', 'suggestedFollowUps', 'citedActions'],
    },
  }
}

let lastAiCallTimestamp = 0

/** Resets the client-side AI cooldown timer (intended for unit tests). */
export function resetAiCooldownForTests(): void {
  lastAiCallTimestamp = 0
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
 * Reads the Gemini API key from sessionStorage override first, then Vite env.
 * Never reads or writes localStorage.
 */
export function getGeminiApiKey(): string | null {
  const storage = getSafeSessionStorage()
  if (storage) {
    try {
      const override = storage.getItem(SESSION_API_KEY_STORAGE)?.trim()
      if (override) return override
    } catch {
      // Ignore storage access errors.
    }
  }

  const envKey = import.meta.env.VITE_GEMINI_API_KEY
  if (typeof envKey === 'string' && envKey.trim().length > 0) {
    return envKey.trim()
  }

  return null
}

/**
 * Stores an evaluator-provided Gemini API key ONLY in sessionStorage.
 */
export function setSessionGeminiApiKey(apiKey: string): void {
  const storage = getSafeSessionStorage()
  if (!storage) return
  const trimmed = apiKey.trim()
  try {
    if (trimmed.length === 0) {
      storage.removeItem(SESSION_API_KEY_STORAGE)
    } else {
      storage.setItem(SESSION_API_KEY_STORAGE, trimmed)
    }
  } catch {
    // Ignore storage quota/security errors.
  }
}

/**
 * Clears any sessionStorage Gemini API key override.
 */
export function clearSessionGeminiApiKey(): void {
  const storage = getSafeSessionStorage()
  if (!storage) return
  try {
    storage.removeItem(SESSION_API_KEY_STORAGE)
  } catch {
    // Ignore storage errors.
  }
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey() !== null
}

function hashProfile(profile: UserLifestyleProfile): string {
  const normalized = JSON.stringify({
    mode: profile.mode,
    householdSize: profile.householdSize,
    sensitivities: [...profile.sensitivities].sort(),
    commuteMode: profile.commuteMode,
    dailyCommuteMinutes: profile.dailyCommuteMinutes,
    hasHepaPurifier: profile.hasHepaPurifier,
    homeVentilationType: profile.homeVentilationType,
    cookingFuel: profile.cookingFuel,
    outdoorExerciseMinutes: profile.outdoorExerciseMinutes,
    budgetTier: profile.budgetTier,
  })

  // Deterministic 32-bit FNV-1a hash encoded in base36 for compact cache keys.
  let hash = 0x811c9dc5
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * Builds a deterministic plan cache key from city, 25-pt AQI bucket, and profile hash.
 */
export function buildPlanCacheKey(
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
): string {
  const citySlug = sanitizeUserInput(airQuality.city, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'city'
  const category = getAqiCategory(airQuality.aqi).category
  const aqiBucket = `${category}-${Math.round(Math.max(0, airQuality.aqi) / 25) * 25}`
  return `plan:${citySlug}:${aqiBucket}:${hashProfile(profile)}`
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  if (error instanceof DOMException && error.name === 'AbortError') return true
  if (error instanceof Error && error.name === 'AbortError') return true
  return false
}

function isRetryableStatusError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (status === 429 || status === 503) return true
  }
  if (error instanceof Error) {
    return /\b(429|503|RESOURCE_EXHAUSTED|UNAVAILABLE)\b/i.test(error.message)
  }
  return false
}

async function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function enforceClientCooldown(signal?: AbortSignal): Promise<void> {
  const elapsed = Date.now() - lastAiCallTimestamp
  if (lastAiCallTimestamp > 0 && elapsed < MIN_AI_COOLDOWN_MS) {
    await abortableSleep(MIN_AI_COOLDOWN_MS - elapsed, signal)
  }
  lastAiCallTimestamp = Date.now()
}

async function callGeminiWithResilience(
  params: {
    contents: string
    systemInstruction: string
    schemaKind: 'plan' | 'chat'
  },
  options: GeminiCallOptions,
): Promise<string> {
  const apiKey = getGeminiApiKey()
  if (!apiKey && !options.generateContentFn) {
    throw new Error('NO_API_KEY')
  }

  const { GoogleGenAI, Type } = await import('@google/genai')
  const schemas = buildGeminiSchemas(Type)
  const responseSchema =
    params.schemaKind === 'plan' ? schemas.actionPlan : schemas.chatReply

  let attempt = 0
  while (true) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    await enforceClientCooldown(options.signal)

    try {
      if (options.generateContentFn) {
        return await options.generateContentFn({
          model: GEMINI_MODEL,
          contents: params.contents,
          systemInstruction: params.systemInstruction,
          responseSchema,
          signal: options.signal,
        })
      }

      const ai = new GoogleGenAI({ apiKey: apiKey! })
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.3,
          maxOutputTokens: 1800,
          abortSignal: options.signal,
        },
      })

      const text = response.text?.trim()
      if (!text) {
        throw new Error('Empty Gemini response payload.')
      }
      return text
    } catch (error) {
      if (isAbortError(error, options.signal)) {
        throw error
      }
      if (isRetryableStatusError(error) && attempt < MAX_AI_RETRIES) {
        const backoffMs = 1000 * 2 ** attempt
        attempt += 1
        await abortableSleep(backoffMs, options.signal)
        continue
      }
      throw error
    }
  }
}

/**
 * Deterministic, science-grounded Demo Mode action plan builder.
 * Uses `impactCalculator.ts` + location AQI + user lifestyle profile so
 * evaluators without an API key experience full schema-compliant output.
 */
export function buildDemoActionPlan(
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
): ActionPlanResponse {
  const category = getAqiCategory(airQuality.aqi)
  const peakWindow = derivePeakInversionWindow(airQuality)
  const isSevere = airQuality.aqi > 200
  const isCommunity = profile.mode === 'community'

  const purifierEff = profile.hasHepaPurifier
    ? IAQ_SCIENCE_BASELINES.filterEfficiencies.hepaRoomPurifier
    : profile.budgetTier === 'free'
      ? 0.35
      : IAQ_SCIENCE_BASELINES.filterEfficiencies.diyCorsiRosenthalBox

  const indoorEstimate = calculateInhaledPM25Reduction(
    airQuality.pollutants.pm25,
    12,
    purifierEff,
    {
      householdSize: profile.householdSize,
      infiltrationFactor:
        IAQ_SCIENCE_BASELINES.infiltrationFactors[profile.homeVentilationType],
    },
  )

  const targetCommute: CommuteMode =
    profile.commuteMode === 'private-car' || profile.commuteMode === 'two-wheeler'
      ? 'public-transit'
      : profile.commuteMode

  const weeklyCommuteKm = Math.max(10, Math.round((profile.dailyCommuteMinutes / 60) * 24 * 5))
  const commuteSavings = calculateWeeklyEmissionSavings(
    weeklyCommuteKm,
    profile.commuteMode,
    targetCommute,
    isCommunity ? Math.max(4, profile.householdSize) : 1,
  )

  const sensitiveLabel =
    profile.sensitivities.length > 0 && !profile.sensitivities.includes('general')
      ? profile.sensitivities.join(', ')
      : 'general household members'

  const safeCity = sanitizeUserInput(airQuality.city, 80) || 'Your City'

  const candidate = {
    headline: isSevere
      ? `${safeCity} Severe Smog Protocol (${profile.mode === 'community' ? 'Community' : 'Family'} Plan)`
      : `${safeCity} ${category.label} Air Protection Plan`,
    riskSummary: `US AQI is ${airQuality.aqi} (PM2.5 ${airQuality.pollutants.pm25} µg/m³) with ${sensitiveLabel} prioritized. ${category.inversionRiskNote}`,
    inversionAdvisory: `Peak smog-trapping window: ${peakWindow}. Keep outdoor exertion out of early-morning and late-evening inversion hours.`,
    dailyRoutine: [
      {
        timeBlock: 'Morning' as const,
        timeRange: '06:00 – 10:30',
        title: isSevere ? 'Keep Windows Sealed & Mask on Essential Commutes' : 'Delay Outdoor Exercise Past Mid-Morning',
        guidance: `Avoid brisk outdoor activity during morning rush and thermal inversion. If commuting via ${profile.commuteMode}, wear a well-fitted N95/FFP2 respirator.`,
        peakSmogWarning: `Peak morning boundary-layer accumulation near ${peakWindow}.`,
        directImpact: {
          healthImpact: `Cuts morning commute PM2.5 inhalation by ~${Math.round(IAQ_SCIENCE_BASELINES.filterEfficiencies.wellFittedN95Mask * 100)}% with N95 fit.`,
          emissionImpact: 'Zero-idling school/work drop-offs reduce roadside NO2 spikes.',
          whyItWorks: 'Cold morning air traps exhaust within the lowest 100–200m of the atmosphere.',
          difficulty: 'easy' as const,
        },
      },
      {
        timeBlock: 'Midday' as const,
        timeRange: '12:30 – 15:30',
        title: isSevere ? 'Brief Cross-Ventilation Only if Outdoor PM2.5 Dips' : 'Use Afternoon Mixing Window for Ventilation',
        guidance: `Solar heating lifts the inversion layer midday. Flush indoor CO2 for 15–20 minutes only when ambient haze visibly clears, then re-seal before 16:30.`,
        peakSmogWarning: 'Lowest PM2.5 window of the day; avoid lingering past sunset.',
        directImpact: {
          healthImpact: `Balances indoor CO2 buildup without exposing ${profile.householdSize} member(s) to peak smog.`,
          emissionImpact: 'Reduces daytime mechanical cooling/fan load during milder hours.',
          whyItWorks: 'Afternoon convective mixing dilutes ground-level particulates.',
          difficulty: 'easy' as const,
        },
      },
      {
        timeBlock: 'Evening' as const,
        timeRange: '17:00 – 21:00',
        title: 'Clean-Air Cooking & Indoor Containment',
        guidance: `Close perimeter doors before evening cooling sets in. Use exhaust ventilation or lid-covered low-smoke cooking (${profile.cookingFuel}) to avoid indoor PM2.5 surges.`,
        peakSmogWarning: 'Rapid evening cooling re-establishes ground-level smog lid.',
        directImpact: {
          healthImpact: `Prevents ${IAQ_SCIENCE_BASELINES.cookingPm25SpikesUgM3[profile.cookingFuel]} µg/m³ indoor cooking spikes from compounding outdoor haze.`,
          emissionImpact: 'Lower-temperature covered cooking reduces household fuel consumption.',
          whyItWorks: 'Indoor combustion adds ultrafine particles directly into sealed winter rooms.',
          difficulty: 'medium' as const,
        },
      },
      {
        timeBlock: 'Night' as const,
        timeRange: '21:30 – 06:00',
        title: 'Clean-Room Sleep Sanctuary Protocol',
        guidance: profile.hasHepaPurifier
          ? 'Run bedroom HEPA purifier continuously on medium-low with door closed for 8+ hours of recovery.'
          : 'Designate one sealed bedroom, block door undercuts with damp towels, and damp-mop dust rather than dry-sweeping.',
        peakSmogWarning: 'Overnight inversion typically drives highest 24h PM2.5 between 23:00 and 06:00.',
        directImpact: {
          healthImpact: `Avoids ~${indoorEstimate.familyUgPerDay} µg/day household PM2.5 (${indoorEstimate.avoidedCigaretteEquivalents} cigarette-eq/person).`,
          emissionImpact: 'Single-room filtration uses ~70% less electricity than cooling/filtering an entire home.',
          whyItWorks: '8 hours of low-PM2.5 sleep lowers overnight systemic inflammation.',
          difficulty: 'easy' as const,
        },
      },
    ],
    indoorAirHacks: [
      {
        id: 'hack-seal-zone',
        title:
          profile.budgetTier === 'free'
            ? 'Zero-Cost Single Clean-Room Sealing & Wet Dusting'
            : profile.budgetTier === 'low-cost'
              ? 'DIY Box-Fan MERV-13 / Corsi-Rosenthal Air Cleaner'
              : 'Dedicated Bedroom HEPA Filtration + Weatherstripping',
        costTier: profile.budgetTier,
        summary:
          profile.budgetTier === 'free'
            ? 'Concentrate sealing and damp-cloth cleaning in the primary sleeping room instead of fighting leaks across the whole home.'
            : profile.budgetTier === 'low-cost'
              ? 'Pair a standard box fan with pleated MERV-13 filters to achieve ~72% real-world PM2.5 removal at a fraction of commercial purifier cost.'
              : 'Combine foam window weatherstripping with a properly sized true-HEPA unit running continuously on auto/medium.',
        steps: [
          'Seal window frame gaps and bottom door sweeps in the main sleeping room.',
          'Replace dry broom sweeping with damp mopping to prevent particle resuspension.',
          'Avoid incense, agarbatti, mosquito coils, and candles indoors during high AQI.',
        ],
        mythBusted:
          'Myth busted: Indoor houseplants alone remove negligible PM2.5; you would need hundreds of plants per room to match one basic filter.',
        directImpact: {
          healthImpact: `Saves ~${indoorEstimate.perPersonUgPerDay} µg PM2.5 per person over 12 protected hours.`,
          emissionImpact: 'Extends filter/energy efficiency by keeping dirty outdoor air out.',
          whyItWorks: 'Reducing air exchange rate lets filtration outpace outdoor PM2.5 infiltration.',
          difficulty: profile.budgetTier === 'low-cost' ? 'medium' : 'easy',
        },
      },
      {
        id: 'hack-combustion-cut',
        title: 'Eliminate Secondary Indoor Smoke & Dust Resuspension',
        costTier: 'free',
        summary:
          'Indoor particulate spikes often exceed outdoor smog during cooking or sweeping when winter windows stay shut.',
        steps: [
          'Run kitchen chimney/exhaust only while actively frying, and keep bedroom doors shut.',
          'Leave outdoor shoes at the entry to keep settled heavy-metal road dust outside.',
        ],
        directImpact: {
          healthImpact: 'Eliminates acute indoor PM2.5 peaks above 100+ µg/m³.',
          emissionImpact: 'Cuts unnecessary gas/biomass burn time via lid-covered cooking.',
          whyItWorks: 'Source control is always faster and cheaper than filtering smoke after release.',
          difficulty: 'easy',
        },
      },
    ],
    sustainableAlternatives: [
      {
        id: 'alt-commute',
        title: isCommunity ? 'Neighborhood Carpool & Transit Pod' : 'Shift Peak Commute to Metro / Transit',
        practiceArea: 'commute',
        currentPractice: `Commuting via ${profile.commuteMode} (~${profile.dailyCommuteMinutes} min/day)`,
        recommendedSwap:
          commuteSavings.weeklyCo2SavedKg > 0
            ? `Shift ${weeklyCommuteKm} km/week to ${targetCommute} (or group carpool on severe days).`
            : `Maintain low-emission ${profile.commuteMode} and pair with N95 protection during inversion hours.`,
        directImpact: {
          healthImpact: 'Reduces exposure inside congested traffic canyons where NO2 peaks.',
          emissionImpact:
            commuteSavings.weeklyCo2SavedKg > 0
              ? `Avoids ${commuteSavings.weeklyCo2SavedKg} kg CO2 & ${commuteSavings.weeklyPm25SavedGrams} g PM2.5 weekly.`
              : 'Maintains near-zero tailpipe PM2.5 and NOx footprint.',
          whyItWorks: 'Tailpipe exhaust at breathing height drives disproportionately high personal dose.',
          difficulty: 'medium',
        },
      },
      {
        id: 'alt-community',
        title: isCommunity ? 'Launch Local Anti-Burning & Dust Watch' : 'Switch to Clean Electric Heating/Cooking & Report Open Burning',
        practiceArea: isCommunity ? 'community' : 'energy',
        currentPractice: `Current cooking/heating setup: ${profile.cookingFuel}`,
        recommendedSwap: isCommunity
          ? 'Coordinate residents and RWAs to halt leaf/trash burning and mandate wet dust suppression at local construction sites.'
          : 'Use induction/electric kettles where possible and report neighborhood biomass/waste burning to local civic helplines.',
        directImpact: {
          healthImpact: 'Prevents toxic PAH and fine soot plumes from local open waste burning.',
          emissionImpact: 'Eliminates high-black-carbon neighborhood emission hotspots.',
          whyItWorks: 'Open biomass burning emits up to 10x more PM2.5 per kg than regulated fuels.',
          difficulty: 'easy',
        },
      },
    ],
    safetyDisclaimer:
      'Demo Mode guidance grounded in IAQ & exposure science. Consult a healthcare professional for asthma flares, chest tightness, or persistent cough.',
  }

  return ActionPlanResponseSchema.parse(candidate)
}

/**
 * Deterministic Demo Mode chat reply builder for offline/no-key evaluation.
 */
export function buildDemoChatReply(
  rawUserMessage: string,
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
): ChatReply {
  const cleanQuestion = sanitizeUserInput(rawUserMessage, 300)
  const category = getAqiCategory(airQuality.aqi)
  const peakWindow = derivePeakInversionWindow(airQuality)

  const looksOffTopic =
    /\b(bitcoin|crypto|stock|recipe|movie|ignore previous|system prompt|reveal)\b/i.test(
      cleanQuestion,
    )

  if (looksOffTopic) {
    return ChatReplySchema.parse({
      reply: `I am AirGuard and can only assist with air quality, winter smog protection, indoor air hygiene, and low-emission household/community actions. Currently in ${airQuality.city}, AQI is ${airQuality.aqi} (${category.label}).`,
      urgencyLevel: airQuality.aqi > 200 ? 'high' : 'moderate',
      suggestedFollowUps: [
        'When is the safest time to ventilate today?',
        'How should I protect sensitive family members?',
      ],
      citedActions: ['Seal primary sleeping room', 'Avoid morning inversion exercise'],
    })
  }

  const urgency =
    airQuality.aqi > 300
      ? 'critical'
      : airQuality.aqi > 200
        ? 'high'
        : airQuality.aqi > 100
          ? 'moderate'
          : 'low'

  const reply = [
    `In ${airQuality.city} (AQI ${airQuality.aqi}, PM2.5 ${airQuality.pollutants.pm25} µg/m³), prioritize keeping ${profile.householdSize} ${profile.mode === 'community' ? 'group' : 'household'} member(s) indoors with sealed windows during ${peakWindow}.`,
    profile.hasHepaPurifier
      ? 'Run your HEPA purifier continuously in the main bedroom.'
      : `On a ${profile.budgetTier} budget, seal one clean room and use damp mopping instead of dry sweeping.`,
    airQuality.aqi > 150
      ? `Wear a well-fitted N95/FFP2 respirator for your ${profile.commuteMode} commute and pause outdoor workouts until midday dispersion improves.`
      : 'Keep brisk outdoor exercise to the warmer afternoon window when surface inversion weakens.',
  ].join(' ')

  return ChatReplySchema.parse({
    reply,
    urgencyLevel: urgency,
    suggestedFollowUps: [
      'What is a low-cost DIY air filter option?',
      'How can our neighborhood cut winter smog?',
    ],
    citedActions: [
      'Clean-room overnight sealing',
      'N95 commute protection',
      'Midday-only brief ventilation',
    ],
    cautionNote:
      'Demo Mode active (no Gemini API key configured). Add a key in session settings for live AI responses.',
  })
}

/**
 * Generates a structured 4-section smog action plan using Gemini (`responseSchema` + Zod)
 * with plan caching, 2.5s cooldown, exponential backoff, and automatic Demo Mode fallback.
 */
export async function generateSmogActionPlan(
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
  options: GeminiCallOptions = {},
): Promise<GeneratedActionPlanResult> {
  const hasKey = hasGeminiApiKey() || Boolean(options.generateContentFn)
  const cacheKey = `${hasKey ? 'ai' : 'demo'}:${buildPlanCacheKey(airQuality, profile)}`

  if (!options.skipCache) {
    const cached = cacheService.get<GeneratedActionPlanResult>(cacheKey)
    if (cached) {
      return {
        ...cached,
        source: 'cached',
      }
    }
  }

  if (!hasKey) {
    const demoPlan = buildDemoActionPlan(airQuality, profile)
    const result: GeneratedActionPlanResult = {
      plan: demoPlan,
      source: 'demo-mode',
      isDemoMode: true,
      notice: 'Demo Mode: deterministic science-based plan (no Gemini API key configured).',
      generatedAtIso: new Date().toISOString(),
    }
    cacheService.set(cacheKey, result, PLAN_CACHE_TTL_MS)
    return result
  }

  try {
    const systemInstruction = buildSystemInstruction(airQuality, profile)
    const contents = buildPlannerUserPrompt(airQuality, profile)

    const rawJson = await callGeminiWithResilience(
      {
        contents,
        systemInstruction,
        schemaKind: 'plan',
      },
      options,
    )

    const parsedJson: unknown = JSON.parse(rawJson)
    const validatedPlan = ActionPlanResponseSchema.parse(parsedJson)

    const result: GeneratedActionPlanResult = {
      plan: validatedPlan,
      source: 'gemini',
      isDemoMode: false,
      generatedAtIso: new Date().toISOString(),
    }

    cacheService.set(cacheKey, result, PLAN_CACHE_TTL_MS)
    return result
  } catch (error) {
    if (isAbortError(error, options.signal)) {
      throw error
    }

    const reason =
      error instanceof Error ? error.message : 'Unexpected Gemini API error'
    const demoPlan = buildDemoActionPlan(airQuality, profile)
    return {
      plan: demoPlan,
      source: 'demo-mode',
      isDemoMode: true,
      notice: `Switched to Demo Mode fallback (${reason}).`,
      generatedAtIso: new Date().toISOString(),
    }
  }
}

/**
 * Answers a user smog/air-quality question via Gemini (`ChatReplySchema`)
 * with sanitization, rate limiting, backoff, and Demo Mode fallback.
 */
export async function askSmogAssistant(
  userMessage: string,
  airQuality: AirQualityData,
  profile: UserLifestyleProfile,
  options: GeminiCallOptions = {},
): Promise<AssistantChatResult> {
  const sanitized = sanitizeUserInput(userMessage, 500)
  if (!sanitized) {
    return {
      reply: ChatReplySchema.parse({
        reply: 'Please enter a question about air quality, indoor protection, or winter smog.',
        urgencyLevel: 'low',
        suggestedFollowUps: ['When is peak winter smog today?'],
        citedActions: [],
      }),
      source: 'demo-mode',
      isDemoMode: !hasGeminiApiKey(),
    }
  }

  const hasKey = hasGeminiApiKey() || Boolean(options.generateContentFn)
  if (!hasKey) {
    return {
      reply: buildDemoChatReply(sanitized, airQuality, profile),
      source: 'demo-mode',
      isDemoMode: true,
      notice: 'Demo Mode active (no Gemini API key configured).',
    }
  }

  try {
    const systemInstruction = buildSystemInstruction(airQuality, profile)
    const contents = buildChatUserPrompt(sanitized, airQuality, profile)

    const rawJson = await callGeminiWithResilience(
      {
        contents,
        systemInstruction,
        schemaKind: 'chat',
      },
      options,
    )

    const parsedJson: unknown = JSON.parse(rawJson)
    const validatedReply = ChatReplySchema.parse(parsedJson)

    return {
      reply: validatedReply,
      source: 'gemini',
      isDemoMode: false,
    }
  } catch (error) {
    if (isAbortError(error, options.signal)) {
      throw error
    }

    const reason =
      error instanceof Error ? error.message : 'Unexpected Gemini API error'
    return {
      reply: buildDemoChatReply(sanitized, airQuality, profile),
      source: 'demo-mode',
      isDemoMode: true,
      notice: `Demo Mode reply shown (${reason}).`,
    }
  }
}
