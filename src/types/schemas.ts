import { z } from 'zod'

/**
 * Strict runtime validation schemas for structured GenAI responses.
 * Prevents malformed or unexpected LLM output from crashing the UI.
 */

export const DirectImpactSchema = z.object({
  healthImpact: z.string().min(5).max(240),
  emissionImpact: z.string().min(5).max(240),
  whyItWorks: z.string().min(5).max(280),
  difficulty: z.enum(['easy', 'medium', 'high']),
})

export const DailyRoutineItemSchema = z.object({
  timeBlock: z.enum(['Morning', 'Midday', 'Evening', 'Night']),
  timeRange: z.string().min(3).max(40),
  title: z.string().min(3).max(120),
  guidance: z.string().min(10).max(360),
  peakSmogWarning: z.string().min(5).max(240),
  directImpact: DirectImpactSchema,
})

export const IndoorAirHackSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(3).max(120),
  costTier: z.enum(['free', 'low-cost', 'moderate']),
  summary: z.string().min(10).max(360),
  steps: z.array(z.string().min(3).max(180)).min(1).max(5),
  mythBusted: z.string().min(5).max(260).optional(),
  directImpact: DirectImpactSchema,
})

export const SustainableAlternativeSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(3).max(120),
  practiceArea: z.enum(['commute', 'energy', 'community']),
  currentPractice: z.string().min(3).max(140),
  recommendedSwap: z.string().min(5).max(280),
  directImpact: DirectImpactSchema,
})

export const ActionPlanResponseSchema = z.object({
  headline: z.string().min(5).max(160),
  riskSummary: z.string().min(10).max(500),
  inversionAdvisory: z.string().min(5).max(320),
  dailyRoutine: z.array(DailyRoutineItemSchema).length(4),
  indoorAirHacks: z.array(IndoorAirHackSchema).min(2).max(5),
  sustainableAlternatives: z.array(SustainableAlternativeSchema).min(2).max(5),
  safetyDisclaimer: z.string().min(5).max(260),
})

export const ChatReplySchema = z.object({
  reply: z.string().min(1).max(2000),
  urgencyLevel: z.enum(['low', 'moderate', 'high', 'critical']),
  suggestedFollowUps: z.array(z.string().min(3).max(120)).max(4),
  citedActions: z.array(z.string().min(2).max(120)).max(5),
  cautionNote: z.string().max(260).optional(),
})

export type DirectImpactPlan = z.infer<typeof DirectImpactSchema>
export type DailyRoutineItem = z.infer<typeof DailyRoutineItemSchema>
export type IndoorAirHack = z.infer<typeof IndoorAirHackSchema>
export type SustainableAlternative = z.infer<typeof SustainableAlternativeSchema>
export type ActionPlanResponse = z.infer<typeof ActionPlanResponseSchema>
export type ChatReply = z.infer<typeof ChatReplySchema>
