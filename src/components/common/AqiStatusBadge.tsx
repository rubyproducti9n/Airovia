import {
  AlertTriangle,
  CloudSun,
  OctagonAlert,
  ShieldAlert,
  ShieldCheck,
  Siren,
} from 'lucide-react'
import { getAqiCategory } from '../../utils/aqiHelpers'

interface AqiStatusBadgeProps {
  readonly aqi: number
  readonly compact?: boolean
}

const TOKEN_STYLES = {
  'status-good': 'border-status-good/45 bg-status-good/12 text-status-good',
  'status-moderate': 'border-status-moderate/45 bg-status-moderate/12 text-status-moderate',
  'status-sensitive': 'border-status-sensitive/45 bg-status-sensitive/12 text-status-sensitive',
  'status-unhealthy': 'border-status-unhealthy/45 bg-status-unhealthy/12 text-status-unhealthy',
  'status-very-unhealthy':
    'border-status-very-unhealthy/45 bg-status-very-unhealthy/12 text-status-very-unhealthy',
  'status-hazardous': 'border-status-hazardous/50 bg-status-hazardous/15 text-status-hazardous',
} as const

function renderCategoryIcon(iconName: ReturnType<typeof getAqiCategory>['iconName']) {
  const props = { className: 'h-4 w-4 shrink-0', 'aria-hidden': true as const }
  switch (iconName) {
    case 'ShieldCheck':
      return <ShieldCheck {...props} />
    case 'CloudSun':
      return <CloudSun {...props} />
    case 'AlertTriangle':
      return <AlertTriangle {...props} />
    case 'ShieldAlert':
      return <ShieldAlert {...props} />
    case 'OctagonAlert':
      return <OctagonAlert {...props} />
    case 'Siren':
      return <Siren {...props} />
  }
}

/**
 * Color-blind-safe AQI severity badge pairing Lucide icons with explicit text labels.
 */
export function AqiStatusBadge({ aqi, compact = false }: AqiStatusBadgeProps) {
  const meta = getAqiCategory(aqi)
  const displayLabel = meta.category === 'hazardous' ? 'Severe' : meta.label

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${TOKEN_STYLES[meta.colorToken]}`}
      aria-label={meta.accessibleLabel}
    >
      {renderCategoryIcon(meta.iconName)}
      <span>
        {compact ? `${displayLabel} • ${aqi}` : `${displayLabel} • ${aqi} AQI`}
      </span>
    </span>
  )
}
