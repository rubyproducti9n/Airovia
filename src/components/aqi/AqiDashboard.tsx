import {
  DoorClosed,
  Droplets,
  RefreshCw,
  Thermometer,
  Wind,
  WifiOff,
} from 'lucide-react'
import { useState } from 'react'
import { IAQ_SCIENCE_BASELINES } from '../../data/iaqBaselines'
import type { AirQualityData, HourlyAirQualityPoint } from '../../types'
import {
  deriveBestVentilationWindow,
  getAqiCategory,
} from '../../utils/aqiHelpers'
import { AqiStatusBadge } from '../common/AqiStatusBadge'

interface AqiDashboardProps {
  readonly airQuality: AirQualityData
  readonly isLoading: boolean
  readonly onRefresh: () => void
}

function formatHourShort(iso: string): string {
  const match = /T(\d{2}:\d{2})/.exec(iso)
  return match?.[1] ?? iso.slice(11, 16)
}

function getBarColorClass(pm25: number): string {
  if (pm25 <= 15) return 'fill-status-good'
  if (pm25 <= 35) return 'fill-status-moderate'
  if (pm25 <= 55) return 'fill-status-sensitive'
  if (pm25 <= 150) return 'fill-status-unhealthy'
  if (pm25 <= 250) return 'fill-status-very-unhealthy'
  return 'fill-status-hazardous'
}

/**
 * Live smog telemetry banner with color-blind-safe status indicators,
 * pollutant breakdown, best ventilation window, and 24-hour PM2.5 peak sparkline.
 */
export function AqiDashboard({ airQuality, isLoading, onRefresh }: AqiDashboardProps) {
  const category = getAqiCategory(airQuality.aqi)
  const ventilation = deriveBestVentilationWindow(
    airQuality.hourlyTrend,
    airQuality.pollutants.pm25,
  )
  const whoRatio = (
    airQuality.pollutants.pm25 / IAQ_SCIENCE_BASELINES.who24hPm25GuidelineUgM3
  ).toFixed(1)

  const hourly: readonly HourlyAirQualityPoint[] = airQuality.hourlyTrend ?? []
  const maxPm25 = Math.max(
    60,
    ...hourly.map((point) => point.pm25),
    airQuality.pollutants.pm25,
  )
  const peakPoint = hourly.reduce<HourlyAirQualityPoint | null>(
    (best, point) => (!best || point.pm25 > best.pm25 ? point : best),
    null,
  )
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const inspectedPoint =
    hoveredIndex !== null && hourly[hoveredIndex] ? hourly[hoveredIndex] : peakPoint

  return (
    <section
      aria-labelledby="aqi-telemetry-heading"
      className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6"
    >
      {/* Top row: location, source status, and refresh */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              id="aqi-telemetry-heading"
              className="text-xl font-semibold tracking-tight text-ink-primary sm:text-2xl"
            >
              {airQuality.city}
            </h1>
            <AqiStatusBadge aqi={airQuality.aqi} />
            {airQuality.isFallback ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-status-sensitive/40 bg-status-sensitive/10 px-2.5 py-0.5 text-xs font-medium text-status-sensitive">
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Offline Preset
              </span>
            ) : (
              <span className="rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                {airQuality.source === 'cached' ? 'Cached (15m)' : 'Live Open-Meteo'}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-secondary">{airQuality.stationName}</p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          aria-label="Refresh live air quality data"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-accent' : ''}`}
            aria-hidden="true"
          />
          <span>{isLoading ? 'Updating...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Main grid: pollutants + ventilation window + 24h sparkline */}
      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        {/* Pollutants & weather context */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
            <p className="text-xs font-medium text-ink-muted">PM2.5</p>
            <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
              {airQuality.pollutants.pm25}
              <span className="ml-1 text-xs font-normal text-ink-muted">µg/m³</span>
            </p>
            <p className="mt-1 text-xs text-ink-secondary">{whoRatio}× WHO limit</p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
            <p className="text-xs font-medium text-ink-muted">PM10</p>
            <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
              {airQuality.pollutants.pm10}
              <span className="ml-1 text-xs font-normal text-ink-muted">µg/m³</span>
            </p>
            <p className="mt-1 text-xs text-ink-secondary">Coarse dust &amp; smoke</p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
            <p className="text-xs font-medium text-ink-muted">NO₂</p>
            <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
              {airQuality.pollutants.no2 ?? '—'}
              <span className="ml-1 text-xs font-normal text-ink-muted">µg/m³</span>
            </p>
            <p className="mt-1 text-xs text-ink-secondary">Traffic &amp; combustion</p>
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3.5">
            <p className="text-xs font-medium text-ink-muted">Inversion Risk</p>
            <p className="mt-1 text-xl font-semibold capitalize text-ink-primary">
              {airQuality.inversionRisk ?? 'Moderate'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              {typeof airQuality.temperatureC === 'number' && (
                <span className="inline-flex items-center gap-0.5">
                  <Thermometer className="h-3 w-3" aria-hidden="true" />
                  {airQuality.temperatureC.toFixed(0)}°C
                </span>
              )}
              {typeof airQuality.windSpeedKmh === 'number' && (
                <span className="inline-flex items-center gap-0.5">
                  <Wind className="h-3 w-3" aria-hidden="true" />
                  {airQuality.windSpeedKmh.toFixed(0)} km/h
                </span>
              )}
              {typeof airQuality.humidityPct === 'number' && (
                <span className="inline-flex items-center gap-0.5">
                  <Droplets className="h-3 w-3" aria-hidden="true" />
                  {Math.round(airQuality.humidityPct)}%
                </span>
              )}
            </div>
          </div>

          {/* Best Ventilation Window */}
          <div className="col-span-2 flex items-start gap-3 rounded-xl border border-border-subtle bg-canvas/60 p-3.5 sm:col-span-4">
            <div
              className={`mt-0.5 rounded-lg p-2 ${
                ventilation.shouldKeepSealed
                  ? 'bg-status-unhealthy/15 text-status-unhealthy'
                  : 'bg-status-good/15 text-status-good'
              }`}
            >
              {ventilation.shouldKeepSealed ? (
                <DoorClosed className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Wind className="h-4 w-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Best Ventilation Window
                </span>
                <span className="font-mono text-xs font-semibold text-ink-primary">
                  {ventilation.windowLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary">{ventilation.guidance}</p>
            </div>
          </div>
        </div>

        {/* 24-hour PM2.5 sparkline */}
        <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface-elevated p-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                24-Hour PM2.5 Inversion Curve
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">{category.inversionRiskNote}</p>
            </div>
            {inspectedPoint && (
              <div className="shrink-0 rounded-md border border-border-subtle bg-canvas px-2 py-1 text-right">
                <span className="block font-mono text-[11px] text-ink-muted">
                  {formatHourShort(inspectedPoint.timeIso)}
                </span>
                <span className="font-mono text-xs font-semibold text-ink-primary">
                  {inspectedPoint.pm25} µg/m³
                </span>
              </div>
            )}
          </div>

          {hourly.length > 0 ? (
            <div className="mt-3">
              <svg
                viewBox={`0 0 ${hourly.length * 14} 76`}
                className="h-24 w-full overflow-visible"
                role="img"
                aria-label={`24-hour PM2.5 hourly bar chart for ${airQuality.city}. Peak PM2.5 is ${
                  peakPoint ? `${peakPoint.pm25} µg/m³ at ${formatHourShort(peakPoint.timeIso)}` : 'unavailable'
                }.`}
              >
                {hourly.map((point, index) => {
                  const barHeight = Math.max(6, Math.round((point.pm25 / maxPm25) * 64))
                  const x = index * 14 + 2
                  const y = 70 - barHeight
                  const isPeak = peakPoint?.timeIso === point.timeIso
                  return (
                    <g
                      key={point.timeIso}
                      tabIndex={0}
                      role="button"
                      aria-label={`${formatHourShort(point.timeIso)}: PM2.5 ${point.pm25} µg/m³`}
                      onMouseEnter={() => setHoveredIndex(index)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      onFocus={() => setHoveredIndex(index)}
                      onBlur={() => setHoveredIndex(null)}
                      className="cursor-pointer outline-none"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={10}
                        height={barHeight}
                        rx={2}
                        className={`${getBarColorClass(point.pm25)} transition-opacity ${
                          hoveredIndex === index || isPeak ? 'opacity-100' : 'opacity-75'
                        }`}
                      />
                      {isPeak && (
                        <circle
                          cx={x + 5}
                          cy={Math.max(3, y - 4)}
                          r={2}
                          className="fill-ink-primary"
                        />
                      )}
                    </g>
                  )
                })}
              </svg>
              <div className="mt-1 flex justify-between font-mono text-[11px] text-ink-muted">
                <span>{formatHourShort(hourly[0]!.timeIso)}</span>
                <span>Midday</span>
                <span>{formatHourShort(hourly[hourly.length - 1]!.timeIso)}</span>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-ink-muted">
              Hourly PM2.5 curve unavailable for this station.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
