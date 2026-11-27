import type { ReactNode } from 'react'

interface DashboardShellProps {
  readonly header: ReactNode
  readonly children: ReactNode
}

/**
 * Accessible single-page shell providing Skip-to-content link,
 * semantic landmarks, and matte dark charcoal layout container.
 */
export function DashboardShell({ header, children }: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>

      {header}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 outline-none sm:px-6"
      >
        {children}
      </main>
    </div>
  )
}
