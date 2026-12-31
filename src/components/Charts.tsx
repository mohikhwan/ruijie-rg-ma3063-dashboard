import React, { useId, useState } from 'react'
import { formatBytes, formatBytesCompact, formatMbps } from '../utils/format'

interface SparklineProps {
  values: number[]
  labels?: string[]
  unit?: string
  color?: string
  height?: number
  max?: number
  min?: number
  fillOpacity?: number
  interactive?: boolean
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  labels,
  unit = '',
  color = '#0ea5e9',
  height = 44,
  max,
  min = 0,
  fillOpacity = 0.16,
  interactive = true,
}) => {
  const uid = useId().replace(/:/g, '')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const hasRealValues = values.length > 0
  const safeValues = values.length > 1 ? values : values.length === 1 ? [values[0], values[0]] : [0, 0]
  const width = 200
  const peak = max !== undefined ? max : Math.max(...safeValues, 1)
  const floor = Math.min(min, ...safeValues)
  const range = Math.max(peak - floor, 1)
  const padY = 4

  const points = safeValues.map((val, idx) => {
    const x = (idx / Math.max(safeValues.length - 1, 1)) * width
    const y = height - padY - ((val - floor) / range) * (height - padY * 2)
    return { x, y }
  })

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`
  const gradId = `spark-${uid}`

  const handlePointerX = (clientX: number, rect: DOMRect) => {
    if (!interactive || !hasRealValues || rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const idx = Math.round(ratio * (safeValues.length - 1))
    setHoverIdx(idx)
  }

  const activeIdx = hoverIdx !== null && hoverIdx < safeValues.length ? hoverIdx : null
  const activeVal = activeIdx !== null ? safeValues[activeIdx] : null
  const activePct = activeIdx !== null ? (activeIdx / Math.max(safeValues.length - 1, 1)) * 100 : 0
  const activeYPct =
    activeIdx !== null ? (points[activeIdx].y / Math.max(height, 1)) * 100 : 50
  const activeLabel =
    activeIdx !== null
      ? labels?.[Math.min(activeIdx, Math.max(0, (labels?.length ?? 1) - 1))]
      : undefined

  return (
    <div
      className={`relative select-none ${interactive && hasRealValues ? 'cursor-crosshair' : ''}`}
      style={{ height }}
      onMouseMove={(e) => handlePointerX(e.clientX, e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setHoverIdx(null)}
      onTouchMove={(e) => {
        const touch = e.touches[0]
        if (touch) handlePointerX(touch.clientX, e.currentTarget.getBoundingClientRect())
      }}
      onTouchEnd={() => setHoverIdx(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={fillOpacity} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {activeIdx !== null && activeVal !== null && (
        <>
          <div
            className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-slate-400/60 dark:border-slate-500/60"
            style={{ left: `${activePct}%` }}
          />
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white dark:ring-slate-900"
            style={{ left: `${activePct}%`, top: `${activeYPct}%`, backgroundColor: color }}
          />
          <div
            className="pointer-events-none absolute -top-2 z-20 -translate-y-full whitespace-nowrap rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[10.5px] shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-slate-900/95"
            style={
              activePct > 60
                ? { right: `${Math.max(0, 100 - activePct)}%` }
                : { left: `${activePct}%` }
            }
          >
            <div className="flex items-center gap-2 font-mono-tabular">
              {activeLabel && (
                <span className="text-[10px] text-slate-400">{activeLabel}</span>
              )}
              <span className="font-semibold text-slate-900 dark:text-white">
                {Number.isInteger(activeVal) ? activeVal : activeVal.toFixed(1)}
                {unit}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

interface DualAreaChartProps {
  rxValues: number[]
  txValues: number[]
  times?: string[]
  height?: number
  interactive?: boolean
}

export const DualThroughputChart: React.FC<DualAreaChartProps> = ({
  rxValues,
  txValues,
  times,
  height = 128,
  interactive = true,
}) => {
  const uid = useId().replace(/:/g, '')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const rawCount = Math.max(rxValues.length, txValues.length)
  const hasRealData = rawCount > 0
  const rx =
    rxValues.length > 1
      ? rxValues
      : rxValues.length === 1
        ? [rxValues[0], rxValues[0]]
        : [0, 0]
  const tx =
    txValues.length > 1
      ? txValues
      : txValues.length === 1
        ? [txValues[0], txValues[0]]
        : [0, 0]
  const count = Math.max(rx.length, tx.length, 2)
  const width = 460
  const maxVal = Math.max(...rx, ...tx, 1) * 1.15
  const padY = 8

  const buildPath = (arr: number[]) => {
    const pts = arr.map((v, i) => {
      const x = (i / Math.max(count - 1, 1)) * width
      const y = height - padY - (v / maxVal) * (height - padY * 2)
      return { x, y }
    })
    const line = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ')
    const area = `${line} L ${width} ${height} L 0 ${height} Z`
    return { pts, line, area }
  }

  const rxPaths = buildPath(rx)
  const txPaths = buildPath(tx)
  const rxGradId = `rxGrad-${uid}`
  const txGradId = `txGrad-${uid}`

  const handlePointerX = (clientX: number, rect: DOMRect) => {
    if (!interactive || !hasRealData || rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const idx = Math.round(ratio * (count - 1))
    setHoverIdx(idx)
  }

  const activeIdx = hoverIdx !== null && hoverIdx < count ? hoverIdx : null
  const activeRx = activeIdx !== null ? (rx[activeIdx] ?? 0) : 0
  const activeTx = activeIdx !== null ? (tx[activeIdx] ?? 0) : 0
  const activePct = activeIdx !== null ? (activeIdx / Math.max(count - 1, 1)) * 100 : 0
  const activeRxYPct =
    activeIdx !== null ? ((rxPaths.pts[activeIdx]?.y ?? height) / Math.max(height, 1)) * 100 : 100
  const activeTxYPct =
    activeIdx !== null ? ((txPaths.pts[activeIdx]?.y ?? height) / Math.max(height, 1)) * 100 : 100
  const activeTime =
    activeIdx !== null
      ? times?.[Math.min(activeIdx, Math.max(0, (times?.length ?? 1) - 1))] ||
        `Sample #${activeIdx + 1}`
      : ''

  return (
    <div
      className={`relative select-none ${interactive && hasRealData ? 'cursor-crosshair' : ''}`}
      style={{ height }}
      onMouseMove={(e) => handlePointerX(e.clientX, e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setHoverIdx(null)}
      onTouchMove={(e) => {
        const touch = e.touches[0]
        if (touch) handlePointerX(touch.clientX, e.currentTarget.getBoundingClientRect())
      }}
      onTouchEnd={() => setHoverIdx(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={rxGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={txGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={0}
            x2={width}
            y1={height * ratio}
            y2={height * ratio}
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeDasharray="4 4"
          />
        ))}
        <path d={rxPaths.area} fill={`url(#${rxGradId})`} />
        <path d={txPaths.area} fill={`url(#${txGradId})`} />
        <path
          d={rxPaths.line}
          fill="none"
          stroke="#0ea5e9"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={txPaths.line}
          fill="none"
          stroke="#6366f1"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {activeIdx !== null && (
        <>
          {/* Vertical hover crosshair */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-slate-400/65 dark:border-slate-500/65"
            style={{ left: `${activePct}%` }}
          />
          {/* RX & TX circular markers */}
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-500 ring-2 ring-white dark:ring-slate-900"
            style={{ left: `${activePct}%`, top: `${activeRxYPct}%` }}
          />
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500 ring-2 ring-white dark:ring-slate-900"
            style={{ left: `${activePct}%`, top: `${activeTxYPct}%` }}
          />

          {/* Floating telemetry tooltip */}
          <div
            className="pointer-events-none absolute top-1 z-20 min-w-[144px] rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-2 text-[10.5px] shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-slate-900/95"
            style={
              activePct > 58
                ? { right: `calc(${Math.max(0, 100 - activePct)}% + 10px)` }
                : { left: `calc(${activePct}% + 10px)` }
            }
          >
            <div className="font-mono-tabular mb-1 border-b border-slate-200/70 pb-1 text-[10px] font-semibold text-slate-500 dark:border-white/10 dark:text-slate-400">
              {activeTime}
            </div>
            <div className="space-y-0.5 font-mono-tabular">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full bg-sky-500" />
                  Download
                </span>
                <strong className="font-semibold text-sky-600 dark:text-sky-400">
                  {formatMbps(activeRx)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full bg-indigo-500" />
                  Upload
                </span>
                <strong className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {formatMbps(activeTx)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200/60 pt-0.5 text-[10px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                <span>Total</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatMbps(activeRx + activeTx)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

interface RingGaugeProps {
  percent: number
  size?: number
  strokeWidth?: number
  color?: string
  label?: string
  sublabel?: string
}

export const RingGauge: React.FC<RingGaugeProps> = ({
  percent,
  size = 68,
  strokeWidth = 6,
  color = '#0ea5e9',
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, percent))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.09"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-mono-tabular text-xs font-semibold text-slate-900 dark:text-white">
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && (
          <span className="mt-0.5 text-[9px] font-medium text-slate-400 dark:text-slate-500">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  )
}

export interface TrafficBarPoint {
  key: string
  label: string
  fullLabel: string
  rxBytes: number
  txBytes: number
}

interface StackedTrafficBarChartProps {
  points: TrafficBarPoint[]
  height?: number
  emptyMessage?: string
}

export const StackedTrafficBarChart: React.FC<StackedTrafficBarChartProps> = ({
  points,
  height = 196,
  emptyMessage = 'No recorded traffic data yet.',
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const totals = points.map((p) => p.rxBytes + p.txBytes)
  const maxVal = Math.max(...totals, 1)
  const hasData = totals.some((t) => t > 0)

  const activePoint =
    points.find((p) => p.key === selectedKey) ?? (points.length > 0 ? points[points.length - 1] : null)

  if (points.length === 0) {
    return (
      <div className="glass-inset flex h-44 items-center justify-center rounded-2xl text-xs text-slate-400">
        {emptyMessage}
      </div>
    )
  }

  const leftPad = 46
  const rightPad = 12
  const topPad = 12
  const bottomPad = 26
  const plotHeight = Math.max(80, height - topPad - bottomPad)
  const minBarSlot = points.length > 16 ? 22 : 44
  const svgWidth = Math.max(560, leftPad + rightPad + points.length * minBarSlot)
  const plotWidth = svgWidth - leftPad - rightPad
  const slotWidth = plotWidth / points.length
  const barWidth = Math.max(8, Math.min(28, slotWidth * 0.62))
  const labelEvery = points.length > 20 ? 3 : points.length > 12 ? 2 : 1

  const gridTicks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="space-y-2.5">
      {/* Interactive detail bar for hovered/tapped period */}
      <div className="glass-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
            {activePoint ? activePoint.fullLabel : '—'}
          </span>
          {selectedKey === null && activePoint && (
            <span className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
              Latest
            </span>
          )}
        </div>
        {activePoint ? (
          <div className="font-mono-tabular flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              RX <strong>{formatBytes(activePoint.rxBytes)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
              <span className="h-2 w-2 rounded-full bg-indigo-500" />
              TX <strong>{formatBytes(activePoint.txBytes)}</strong>
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Total {formatBytes(activePoint.rxBytes + activePoint.txBytes)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Scrollable responsive SVG canvas */}
      <div className="overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${height}`}
          className="w-full select-none"
          style={{ minWidth: points.length > 16 ? 560 : 380, height }}
          role="img"
          aria-label="WAN bandwidth usage stacked bar chart"
        >
          <defs>
            <linearGradient id="wanBarRx" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id="wanBarTx" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.88" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines + Y-axis labels */}
          {gridTicks.map((ratio) => {
            const y = topPad + plotHeight * (1 - ratio)
            const tickBytes = hasData ? maxVal * ratio : 0
            return (
              <g key={ratio}>
                <line
                  x1={leftPad}
                  x2={svgWidth - rightPad}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={ratio === 0 ? 0.14 : 0.07}
                  strokeDasharray={ratio === 0 ? undefined : '4 4'}
                />
                <text
                  x={leftPad - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[9.5px]"
                >
                  {formatBytesCompact(tickBytes)}
                </text>
              </g>
            )
          })}

          {/* Stacked RX (bottom) + TX (top) bars */}
          {points.map((pt, idx) => {
            const total = pt.rxBytes + pt.txBytes
            const cx = leftPad + idx * slotWidth + slotWidth / 2
            const bx = cx - barWidth / 2
            const totalH = hasData ? Math.max(total > 0 ? 2 : 0, (total / maxVal) * plotHeight) : 0
            const rxH = total > 0 ? (pt.rxBytes / total) * totalH : 0
            const txH = Math.max(0, totalH - rxH)
            const yBottom = topPad + plotHeight
            const yRx = yBottom - rxH
            const yTx = yRx - txH
            const isSelected = activePoint?.key === pt.key
            const showTick = idx % labelEvery === 0 || idx === points.length - 1

            return (
              <g
                key={pt.key}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedKey(pt.key)}
                onClick={() => setSelectedKey(pt.key)}
              >
                {/* Hover hit area */}
                <rect
                  x={leftPad + idx * slotWidth}
                  y={topPad}
                  width={slotWidth}
                  height={plotHeight + bottomPad}
                  fill={isSelected ? 'currentColor' : 'transparent'}
                  fillOpacity={isSelected ? 0.05 : 0}
                  rx={4}
                />

                {totalH > 0 ? (
                  <>
                    <rect
                      x={bx}
                      y={yRx}
                      width={barWidth}
                      height={Math.max(0.5, rxH)}
                      rx={txH < 1 ? 3 : 0}
                      fill="url(#wanBarRx)"
                      opacity={isSelected ? 1 : 0.84}
                    />
                    {txH > 0.5 && (
                      <rect
                        x={bx}
                        y={yTx}
                        width={barWidth}
                        height={txH}
                        rx={3}
                        fill="url(#wanBarTx)"
                        opacity={isSelected ? 1 : 0.86}
                      />
                    )}
                  </>
                ) : (
                  <rect
                    x={bx}
                    y={yBottom - 2}
                    width={barWidth}
                    height={2}
                    rx={1}
                    fill="currentColor"
                    fillOpacity={0.12}
                  />
                )}

                {showTick && (
                  <text
                    x={cx}
                    y={height - 7}
                    textAnchor="middle"
                    className={`font-mono text-[9.5px] ${
                      isSelected
                        ? 'fill-sky-600 font-semibold dark:fill-sky-400'
                        : 'fill-slate-400'
                    }`}
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
