import { useCallback, useEffect, useRef, useState } from 'react'
import {
  askSmogAssistant,
  clearSessionGeminiApiKey,
  generateSmogActionPlan,
  hasGeminiApiKey,
  setSessionGeminiApiKey,
} from '../services/geminiService'
import type { AirQualityData, UserLifestyleProfile } from '../types'
import type { ActionPlanResponse, ChatReply } from '../types/schemas'
import { sanitizeUserInput } from '../utils/sanitize'

export interface AssistantChatMessage {
  readonly id: string
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly structured?: ChatReply
  readonly isDemoMode?: boolean
  readonly timestampIso: string
}

export interface UseSmogAssistantOptions {
  readonly airQuality: AirQualityData | null
  readonly profile: UserLifestyleProfile
  readonly autoGenerate?: boolean
}

export interface UseSmogAssistantReturn {
  readonly plan: ActionPlanResponse | null
  readonly planSource: 'gemini' | 'cached' | 'demo-mode' | null
  readonly isDemoMode: boolean
  readonly notice: string | null
  readonly isGeneratingPlan: boolean
  readonly planError: string | null
  readonly messages: readonly AssistantChatMessage[]
  readonly isReplying: boolean
  readonly chatError: string | null
  readonly hasApiKey: boolean
  readonly regeneratePlan: (skipCache?: boolean) => Promise<void>
  readonly sendChatMessage: (rawMessage: string) => Promise<void>
  readonly clearChat: () => void
  readonly updateRuntimeApiKey: (apiKey: string) => void
  readonly clearRuntimeApiKey: () => void
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return true
  if (error instanceof Error && error.name === 'AbortError') return true
  return false
}

/**
 * React hook managing AI-generated smog action plans, Q&A chat state,
 * request cancellation, and session-scoped API key overrides.
 */
export function useSmogAssistant({
  airQuality,
  profile,
  autoGenerate = true,
}: UseSmogAssistantOptions): UseSmogAssistantReturn {
  const [plan, setPlan] = useState<ActionPlanResponse | null>(null)
  const [planSource, setPlanSource] = useState<'gemini' | 'cached' | 'demo-mode' | null>(null)
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => !hasGeminiApiKey())
  const [notice, setNotice] = useState<string | null>(null)
  const [isGeneratingPlan, setIsGeneratingPlan] = useState<boolean>(false)
  const [planError, setPlanError] = useState<string | null>(null)

  const [messages, setMessages] = useState<readonly AssistantChatMessage[]>([])
  const [isReplying, setIsReplying] = useState<boolean>(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [hasApiKey, setHasApiKey] = useState<boolean>(() => hasGeminiApiKey())

  const planAbortRef = useRef<AbortController | null>(null)
  const chatAbortRef = useRef<AbortController | null>(null)

  const regeneratePlan = useCallback(
    async (skipCache: boolean = false) => {
      if (!airQuality) return

      planAbortRef.current?.abort()
      const controller = new AbortController()
      planAbortRef.current = controller

      setIsGeneratingPlan(true)
      setPlanError(null)

      try {
        const result = await generateSmogActionPlan(airQuality, profile, {
          signal: controller.signal,
          skipCache,
        })

        if (controller.signal.aborted) return

        setPlan(result.plan)
        setPlanSource(result.source)
        setIsDemoMode(result.isDemoMode)
        setNotice(result.notice ?? null)
      } catch (error) {
        if (isAbortError(error)) return
        setPlanError(
          error instanceof Error ? error.message : 'Unable to generate smog action plan.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsGeneratingPlan(false)
        }
      }
    },
    [airQuality, profile],
  )

  useEffect(() => {
    if (!autoGenerate || !airQuality) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        void regeneratePlan(false)
      }
    })

    return () => {
      cancelled = true
      planAbortRef.current?.abort()
    }
  }, [autoGenerate, airQuality, regeneratePlan])

  useEffect(() => {
    return () => {
      planAbortRef.current?.abort()
      chatAbortRef.current?.abort()
    }
  }, [])

  const sendChatMessage = useCallback(
    async (rawMessage: string) => {
      if (!airQuality) return
      const cleanMessage = sanitizeUserInput(rawMessage, 500)
      if (!cleanMessage) return

      chatAbortRef.current?.abort()
      const controller = new AbortController()
      chatAbortRef.current = controller

      const userEntry: AssistantChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: cleanMessage,
        timestampIso: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, userEntry])
      setIsReplying(true)
      setChatError(null)

      try {
        const result = await askSmogAssistant(cleanMessage, airQuality, profile, {
          signal: controller.signal,
        })

        if (controller.signal.aborted) return

        const assistantEntry: AssistantChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: result.reply.reply,
          structured: result.reply,
          isDemoMode: result.isDemoMode,
          timestampIso: new Date().toISOString(),
        }

        setMessages((prev) => [...prev, assistantEntry])
        setIsDemoMode(result.isDemoMode)
        if (result.notice) {
          setNotice(result.notice)
        }
      } catch (error) {
        if (isAbortError(error)) return
        setChatError(
          error instanceof Error ? error.message : 'Unable to send message to assistant.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsReplying(false)
        }
      }
    },
    [airQuality, profile],
  )

  const clearChat = useCallback(() => {
    chatAbortRef.current?.abort()
    setMessages([])
    setChatError(null)
    setIsReplying(false)
  }, [])

  const updateRuntimeApiKey = useCallback(
    (apiKey: string) => {
      setSessionGeminiApiKey(apiKey)
      const configured = hasGeminiApiKey()
      setHasApiKey(configured)
      setIsDemoMode(!configured)
      if (airQuality) {
        void regeneratePlan(true)
      }
    },
    [airQuality, regeneratePlan],
  )

  const clearRuntimeApiKey = useCallback(() => {
    clearSessionGeminiApiKey()
    const configured = hasGeminiApiKey()
    setHasApiKey(configured)
    setIsDemoMode(!configured)
    if (airQuality) {
      void regeneratePlan(true)
    }
  }, [airQuality, regeneratePlan])

  return {
    plan,
    planSource,
    isDemoMode,
    notice,
    isGeneratingPlan,
    planError,
    messages,
    isReplying,
    chatError,
    hasApiKey,
    regeneratePlan,
    sendChatMessage,
    clearChat,
    updateRuntimeApiKey,
    clearRuntimeApiKey,
  }
}
