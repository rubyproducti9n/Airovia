import { describe, expect, it, vi } from 'vitest'
import { DELHI_SEVERE_SMOG_PRESET } from '../data/presets'
import { askSmogAssistant, generateSmogActionPlan } from '../services/geminiService'
import type { UserLifestyleProfile } from '../types'
import { ActionPlanResponseSchema, ChatReplySchema } from '../types/schemas'

const PROFILE: UserLifestyleProfile = {
  mode: 'family',
  householdSize: 4,
  sensitivities: ['children', 'respiratory'],
  commuteMode: 'private-car',
  dailyCommuteMinutes: 40,
  hasHepaPurifier: false,
  homeVentilationType: 'natural',
  cookingFuel: 'lpg-piped',
  outdoorExerciseMinutes: 30,
  budgetTier: 'low-cost',
}

describe('Zod response schemas & malformed AI fallback', () => {
  it('validates complete structured action plan and chat payloads', () => {
    const impact = {
      healthImpact: 'Reduces inhaled PM2.5 by 60% overnight.',
      emissionImpact: 'Zero-idling morning commute saves 0.4 kg CO2.',
      whyItWorks: 'HEPA filtration captures sub-micron winter aerosols.',
      difficulty: 'easy' as const,
    }

    const validPlan = {
      headline: 'Delhi Severe Smog Family Protocol',
      riskSummary: 'PM2.5 is 295 µg/m³ under calm 3 km/h winds.',
      inversionAdvisory: 'Peak thermal inversion occurs 05:30–09:30 & 19:30–23:30.',
      dailyRoutine: [
        {
          timeBlock: 'Morning',
          timeRange: '06:00 – 10:30',
          title: 'Seal windows & wear N95',
          guidance: 'Keep indoor rooms sealed during morning rush hour.',
          peakSmogWarning: 'Morning boundary layer traps traffic exhaust.',
          directImpact: impact,
        },
        {
          timeBlock: 'Midday',
          timeRange: '12:30 – 15:30',
          title: 'Brief midday air exchange',
          guidance: 'Ventilate briefly only if outdoor haze clears.',
          peakSmogWarning: 'Lowest PM2.5 window of the day.',
          directImpact: impact,
        },
        {
          timeBlock: 'Evening',
          timeRange: '17:00 – 21:00',
          title: 'Low-smoke covered cooking',
          guidance: 'Run exhaust fan and avoid incense or candles.',
          peakSmogWarning: 'Evening cooling re-traps surface emissions.',
          directImpact: impact,
        },
        {
          timeBlock: 'Night',
          timeRange: '21:30 – 06:00',
          title: 'Bedroom clean-room sleep zone',
          guidance: 'Run bedroom HEPA purifier continuously overnight.',
          peakSmogWarning: 'Overnight inversion drives highest PM2.5.',
          directImpact: impact,
        },
      ],
      indoorAirHacks: [
        {
          id: 'hack-1',
          title: 'Single clean-room sealing',
          costTier: 'free',
          summary: 'Concentrate sealing and damp mopping in bedrooms.',
          steps: ['Seal door gaps', 'Damp mop instead of dry sweeping'],
          mythBusted: 'Houseplants alone cannot meaningfully filter PM2.5.',
          directImpact: impact,
        },
        {
          id: 'hack-2',
          title: 'Eliminate indoor smoke sources',
          costTier: 'free',
          summary: 'Pause incense and mosquito coils during smog episodes.',
          steps: ['Use electric vaporizer alternatives', 'Keep doors shut while cooking'],
          directImpact: impact,
        },
      ],
      sustainableAlternatives: [
        {
          id: 'alt-1',
          title: 'Shift commute to Metro',
          practiceArea: 'commute',
          currentPractice: 'Private car commute',
          recommendedSwap: 'Take metro 3 days per week during peak winter smog.',
          directImpact: impact,
        },
        {
          id: 'alt-2',
          title: 'Community anti-burning watch',
          practiceArea: 'community',
          currentPractice: 'Unreported neighborhood leaf burning',
          recommendedSwap: 'Coordinate resident alerts to stop open waste burning.',
          directImpact: impact,
        },
      ],
      safetyDisclaimer: 'Consult a clinician for acute respiratory symptoms.',
    }

    expect(ActionPlanResponseSchema.safeParse(validPlan).success).toBe(true)

    const validChat = {
      reply: 'Keep windows sealed until midday dispersion improves.',
      urgencyLevel: 'high',
      suggestedFollowUps: ['What mask filter grade is best?'],
      citedActions: ['Bedroom clean-room sleep zone'],
    }
    expect(ChatReplySchema.safeParse(validChat).success).toBe(true)
  })

  it('rejects partial or malformed AI JSON and falls back cleanly to Demo Mode', async () => {
    expect(
      ActionPlanResponseSchema.safeParse({ headline: 'Only a headline' }).success,
    ).toBe(false)
    expect(ChatReplySchema.safeParse({ reply: '' }).success).toBe(false)

    const brokenGenerator = vi.fn(async () => '{"headline": "Partial", "dailyRoutine": []}')
    const planResult = await generateSmogActionPlan(DELHI_SEVERE_SMOG_PRESET, PROFILE, {
      generateContentFn: brokenGenerator,
      skipCache: true,
    })

    expect(planResult.isDemoMode).toBe(true)
    expect(planResult.source).toBe('demo-mode')
    expect(ActionPlanResponseSchema.safeParse(planResult.plan).success).toBe(true)

    const nonJsonGenerator = vi.fn(async () => 'not valid json at all')
    const chatResult = await askSmogAssistant(
      'Should we run outdoors?',
      DELHI_SEVERE_SMOG_PRESET,
      PROFILE,
      { generateContentFn: nonJsonGenerator },
    )

    expect(chatResult.isDemoMode).toBe(true)
    expect(ChatReplySchema.safeParse(chatResult.reply).success).toBe(true)
  })
})
