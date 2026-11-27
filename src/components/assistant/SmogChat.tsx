import { Bot, MessageSquare, Send, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import type { AssistantChatMessage } from '../../hooks/useSmogAssistant'
import type { AirQualityData, UserLifestyleProfile } from '../../types'

interface SmogChatProps {
  readonly airQuality: AirQualityData
  readonly profile: UserLifestyleProfile
  readonly messages: readonly AssistantChatMessage[]
  readonly isReplying: boolean
  readonly chatError: string | null
  readonly isDemoMode: boolean
  readonly onSendMessage: (message: string) => Promise<void>
  readonly onClearChat: () => void
}

/**
 * Contextual Smog Q&A Assistant rendered as a side-panel on desktop
 * and a slide-over drawer on mobile/tablet viewports.
 */
export function SmogChat({
  airQuality,
  profile,
  messages,
  isReplying,
  chatError,
  isDemoMode,
  onSendMessage,
  onClearChat,
}: SmogChatProps) {
  const [input, setInput] = useState('')
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  useEffect(() => {
    if (!isMobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isMobileOpen])

  const sensitiveTarget = profile.sensitivities.includes('respiratory')
    ? 'my asthmatic family member'
    : profile.sensitivities.includes('children')
      ? 'school-going kids'
      : 'my household'

  const quickPrompts = [
    `Is it safe to open windows in ${airQuality.city} right now?`,
    `How do I protect ${sensitiveTarget} on a ${profile.budgetTier} budget?`,
    `Draft a no-burning notice for my housing society at ${airQuality.aqi} AQI.`,
  ] as const

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isReplying) return
    setInput('')
    void onSendMessage(trimmed)
  }

  const chatBody = (
    <div className="flex h-full flex-col rounded-2xl border border-border-subtle bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-accent/40 bg-accent/15 p-1.5 text-accent">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">Smog Assistant</h2>
            <p className="text-[11px] text-ink-muted">
              {isDemoMode ? 'Demo Mode Q&A' : 'Gemini Live Q&A'} • {airQuality.city}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              aria-label="Clear conversation"
              className="rounded-md p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            aria-label="Close assistant drawer"
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink-primary lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="border-b border-border-subtle bg-canvas/40 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Quick Context Prompts
        </p>
        <div className="mt-2 flex flex-col gap-1.5">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isReplying}
              onClick={() => {
                void onSendMessage(prompt)
              }}
              className="rounded-lg border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-left text-xs text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink-primary disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Message stream */}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5 max-h-[420px]"
      >
        {messages.length === 0 ? (
          <p className="text-xs leading-relaxed text-ink-muted">
            Ask about window ventilation timing, DIY filters, mask grades, or community alerts for{' '}
            {airQuality.city}.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-6 border border-accent/35 bg-accent/12 text-ink-primary'
                  : 'mr-3 border border-border-subtle bg-surface-elevated text-ink-secondary'
              }`}
            >
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                {msg.role === 'user' ? 'You' : 'AirGuard'}
              </p>
              <p className="whitespace-pre-wrap text-ink-primary">{msg.text}</p>

              {msg.structured && msg.structured.citedActions.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-[11px] text-accent">
                  {msg.structured.citedActions.map((action, idx) => (
                    <li key={idx}>{action}</li>
                  ))}
                </ul>
              )}

              {msg.structured?.cautionNote && (
                <p className="mt-2 border-t border-border-subtle pt-1.5 text-[11px] text-ink-muted">
                  {msg.structured.cautionNote}
                </p>
              )}
            </div>
          ))
        )}

        {isReplying && (
          <div
            aria-label="Assistant is thinking"
            className="mr-3 space-y-2 rounded-xl border border-border-subtle bg-surface-elevated p-3"
          >
            <div className="h-3 w-2/3 animate-pulse rounded bg-surface-hover" />
            <div className="h-3 w-full animate-pulse rounded bg-surface-hover" />
          </div>
        )}

        {chatError && (
          <div
            role="alert"
            className="rounded-xl border border-status-unhealthy/45 bg-status-unhealthy/10 p-3 text-xs text-ink-primary"
          >
            <p>{chatError}</p>
          </div>
        )}
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="border-t border-border-subtle p-3">
        <label htmlFor="smog-chat-input" className="sr-only">
          Ask AirGuard a question about smog or indoor air
        </label>
        <div className="flex items-center gap-2">
          <input
            id="smog-chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about filters, masks, ventilation..."
            maxLength={500}
            className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent"
          />
          <button
            type="submit"
            disabled={isReplying || input.trim().length === 0}
            aria-label="Send question"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  )

  return (
    <>
      {/* Desktop Sticky Side Panel */}
      <aside aria-label="Contextual Smog Assistant" className="hidden lg:block lg:sticky lg:top-28">
        {chatBody}
      </aside>

      {/* Mobile Floating Trigger & Slide-over Drawer */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setIsMobileOpen(true)}
          className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink shadow-xl hover:bg-accent-strong"
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>Ask Smog Assistant</span>
        </button>

        {isMobileOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-black/70"
            role="dialog"
            aria-modal="true"
            aria-label="Smog Assistant Drawer"
          >
            <div className="h-full w-full max-w-sm p-3">{chatBody}</div>
          </div>
        )}
      </div>
    </>
  )
}
