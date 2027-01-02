import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  Radar,
  Radio,
  Search,
  Shield,
  Sparkles,
  Wifi,
  X,
  Zap,
} from 'lucide-react'
import type {
  ApplyWifiChannelItem,
  DashboardSettings,
  WifiBand,
  WifiChannelScanResponse,
  WifiChannelScore,
  WifiChannelWidth,
  WifiOverviewResponse,
} from '../types/dashboard'
import { applyWifiChannel, saveWifiRadio, scanWifiChannels } from '../services/api'
import {
  buildSimulatedChannelScan,
  classifyNeighborOverlap,
  congestionTone,
  evaluateBandRf,
  get5gUniiGroup,
  rssiQuality,
} from '../utils/wifiRf'

interface WifiChannelAnalyzerProps {
  settings: DashboardSettings
  wifiData: WifiOverviewResponse
  locked: boolean
  onApplied: (res: { ok: boolean; requiresConfirm?: boolean; error?: string }) => void
}

interface PendingChannelApply {
  title: string
  items: {
    radioId: string
    band: WifiBand
    fromChannel: number
    toChannel: number
    bandwidth: WifiChannelWidth
    isDfs: boolean
  }[]
}

const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:border-sky-400/40 dark:hover:text-sky-300'

function bandLabel(band: WifiBand): string {
  return band === '5G' ? '5 GHz' : '2.4 GHz'
}

function formatScanTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** Lightweight custom SVG 2.4 GHz spectrum overlap chart (Channels 1–13) */
const Spectrum24Chart: React.FC<{
  channels: WifiChannelScore[]
  neighbors: WifiChannelScanResponse['neighbors']
  activeChannel: number
  recommendedChannel: number
  selectedChannel: number
  onSelectChannel: (ch: number) => void
}> = ({ channels, neighbors, activeChannel, recommendedChannel, selectedChannel, onSelectChannel }) => {
  const W = 720
  const H = 228
  const padL = 44
  const padR = 20
  const padT = 26
  const padB = 40
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const chToX = (ch: number) => padL + ((ch - 0.5) / 13) * plotW
  const rssiToY = (dbm: number) => {
    const clamped = Math.max(-95, Math.min(-30, dbm))
    const norm = (clamped + 95) / 65
    return padT + plotH * (1 - norm)
  }
  const baseY = padT + plotH
  const bandNeighbors = neighbors.filter((n) => n.band === '2.4G')

  const curveColors = ['#f43f5e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b']

  return (
    <div className="space-y-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto min-w-[520px] w-full select-none"
          role="img"
          aria-label="2.4 GHz Wi-Fi channel overlap spectrum chart"
        >
          {/* Horizontal RSSI grid lines */}
          {[-40, -60, -80, -95].map((dbm) => {
            const y = rssiToY(dbm)
            return (
              <g key={dbm}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={dbm === -95 ? 0.2 : 0.08}
                  strokeDasharray={dbm === -95 ? undefined : '3 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {dbm}
                </text>
              </g>
            )
          })}

          {/* Highlight columns for non-overlapping channels 1, 6, 11 */}
          {[1, 6, 11].map((ch) => {
            const x = chToX(ch)
            const colW = plotW / 13
            return (
              <g key={ch}>
                <rect
                  x={x - colW * 0.48}
                  y={padT}
                  width={colW * 0.96}
                  height={plotH}
                  rx={6}
                  fill="#0ea5e9"
                  fillOpacity={0.07}
                />
              </g>
            )
          })}

          {/* Neighbor AP overlapping signal bells */}
          {bandNeighbors.slice(0, 24).map((n, idx) => {
            const halfSpan = n.widthMhz >= 40 ? 3.8 : 2.1
            const xCenter = chToX(n.channel)
            const xLeft = Math.max(padL, chToX(n.channel - halfSpan))
            const xRight = Math.min(W - padR, chToX(n.channel + halfSpan))
            const yPeak = rssiToY(n.rssiDbm)
            const topHalf = Math.max(8, (xRight - xLeft) * 0.28)
            const d = [
              `M ${xLeft.toFixed(1)} ${baseY.toFixed(1)}`,
              `Q ${(xCenter - topHalf * 1.15).toFixed(1)} ${yPeak.toFixed(1)}, ${(xCenter - topHalf * 0.45).toFixed(1)} ${yPeak.toFixed(1)}`,
              `L ${(xCenter + topHalf * 0.45).toFixed(1)} ${yPeak.toFixed(1)}`,
              `Q ${(xCenter + topHalf * 1.15).toFixed(1)} ${yPeak.toFixed(1)}, ${xRight.toFixed(1)} ${baseY.toFixed(1)}`,
              'Z',
            ].join(' ')
            const stroke = curveColors[idx % curveColors.length]
            return (
              <g key={n.bssid}>
                <path d={d} fill={stroke} fillOpacity={0.14} stroke={stroke} strokeWidth={1.6} strokeOpacity={0.75} />
              </g>
            )
          })}

          {/* Router's current active channel marker */}
          {activeChannel >= 1 && activeChannel <= 13 && (
            <g>
              <line
                x1={chToX(activeChannel)}
                y1={padT - 4}
                x2={chToX(activeChannel)}
                y2={baseY}
                stroke="#0284c7"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <rect
                x={chToX(activeChannel) - 28}
                y={4}
                width={56}
                height={16}
                rx={8}
                fill="#0284c7"
              />
              <text
                x={chToX(activeChannel)}
                y={15}
                textAnchor="middle"
                fill="#ffffff"
                className="text-[9.5px] font-bold"
              >
                Current
              </text>
            </g>
          )}

          {/* Recommended channel badge (if distinct from current) */}
          {recommendedChannel >= 1 && recommendedChannel <= 13 && recommendedChannel !== activeChannel && (
            <g>
              <line
                x1={chToX(recommendedChannel)}
                y1={padT - 4}
                x2={chToX(recommendedChannel)}
                y2={baseY}
                stroke="#10b981"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              <rect
                x={chToX(recommendedChannel) - 24}
                y={4}
                width={48}
                height={16}
                rx={8}
                fill="#10b981"
              />
              <text
                x={chToX(recommendedChannel)}
                y={15}
                textAnchor="middle"
                fill="#ffffff"
                className="text-[9.5px] font-bold"
              >
                Best
              </text>
            </g>
          )}

          {/* X-axis channel labels */}
          {Array.from({ length: 13 }, (_, i) => i + 1).map((ch) => {
            const x = chToX(ch)
            const isNonOverlap = ch === 1 || ch === 6 || ch === 11
            const isSelected = ch === selectedChannel
            return (
              <g
                key={ch}
                onClick={() => onSelectChannel(ch)}
                className="cursor-pointer"
              >
                <text
                  x={x}
                  y={baseY + 16}
                  textAnchor="middle"
                  className={`text-[11px] ${
                    isSelected
                      ? 'fill-sky-600 font-bold dark:fill-sky-400'
                      : isNonOverlap
                        ? 'fill-slate-800 font-bold dark:fill-slate-100'
                        : 'fill-slate-400 font-medium'
                  }`}
                >
                  {ch}
                </text>
                {isNonOverlap && (
                  <circle cx={x} cy={baseY + 25} r={2.2} fill="#0ea5e9" />
                )}
              </g>
            )
          })}
          <text x={padL - 8} y={padT - 10} textAnchor="end" className="fill-slate-400 text-[9.5px] font-semibold">
            dBm
          </text>
        </svg>
      </div>

      {/* Clickable per-channel congestion score tiles */}
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-13">
        {channels.map((c) => {
          const tone = congestionTone(c.score)
          const isCurrent = c.channel === activeChannel
          const isRec = c.channel === recommendedChannel
          const isSel = c.channel === selectedChannel
          return (
            <button
              key={c.channel}
              type="button"
              onClick={() => onSelectChannel(c.channel)}
              className={`group flex flex-col items-center rounded-xl border px-1.5 py-2 text-center transition-all ${
                isSel
                  ? 'border-sky-500 bg-sky-500/12 ring-1 ring-sky-500/30 dark:border-sky-400/75 dark:bg-sky-500/18'
                  : 'border-slate-200/80 bg-white/60 hover:border-sky-400/60 dark:border-white/10 dark:bg-white/[0.04]'
              }`}
              title={`Channel ${c.channel}: congestion ${c.score}/100 (${c.neighborCount} direct, ${c.overlapCount} overlapping)`}
            >
              <span className="font-mono-tabular flex items-center gap-0.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">
                {c.channel}
                {c.nonOverlapping && <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />}
              </span>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${Math.max(8, c.score)}%`, backgroundColor: tone.barFill }}
                />
              </div>
              <span className={`font-mono-tabular mt-1 text-[10px] font-semibold ${tone.textClass}`}>
                {c.score}
              </span>
              <span className="mt-0.5 text-[9px] font-semibold text-slate-400">
                {isCurrent ? 'Now' : isRec ? 'Best' : `${c.neighborCount} AP`}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Grouped 5 GHz UNII-1 / DFS / UNII-3 channel utilization visualization */
const Spectrum5Chart: React.FC<{
  channels: WifiChannelScore[]
  activeChannel: number
  recommendedChannel: number
  selectedChannel: number
  includeDfs: boolean
  onSelectChannel: (ch: number) => void
}> = ({ channels, activeChannel, recommendedChannel, selectedChannel, includeDfs, onSelectChannel }) => {
  const groups = useMemo(() => {
    const map: Record<'unii1' | 'dfs' | 'unii3', { label: string; badge: string; items: WifiChannelScore[] }> = {
      unii1: { label: 'UNII-1 (36–48)', badge: 'Non-DFS', items: [] },
      dfs: { label: 'UNII-2 / DFS (52–144)', badge: 'Radar CAC', items: [] },
      unii3: { label: 'UNII-3 (149–165)', badge: 'Non-DFS', items: [] },
    }
    for (const c of channels) {
      map[get5gUniiGroup(c.channel).id].items.push(c)
    }
    return Object.entries(map).filter(([, g]) => g.items.length > 0) as [
      'unii1' | 'dfs' | 'unii3',
      { label: string; badge: string; items: WifiChannelScore[] },
    ][]
  }, [channels])

  return (
    <div className="space-y-3">
      {groups.map(([key, group]) => {
        const dfsDimmed = key === 'dfs' && !includeDfs
        return (
          <div
            key={key}
            className={`glass-inset rounded-2xl p-3.5 transition-opacity ${dfsDimmed ? 'opacity-65' : ''}`}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{group.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    key === 'dfs'
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {group.badge}
                </span>
              </div>
              {dfsDimmed && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Excluded from auto-recommend (enable DFS toggle above to include)
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {group.items.map((c) => {
                const tone = congestionTone(c.score)
                const isCurrent = c.channel === activeChannel
                const isRec = c.channel === recommendedChannel
                const isSel = c.channel === selectedChannel
                return (
                  <button
                    key={c.channel}
                    type="button"
                    onClick={() => onSelectChannel(c.channel)}
                    className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition-all ${
                      isSel
                        ? 'border-sky-500 bg-sky-500/12 ring-1 ring-sky-500/30 dark:border-sky-400/75 dark:bg-sky-500/18'
                        : isCurrent
                          ? 'border-sky-400/60 bg-white/85 dark:border-sky-400/40 dark:bg-white/[0.07]'
                          : 'border-slate-200/80 bg-white/70 hover:border-sky-400/60 dark:border-white/10 dark:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-white">
                        {c.channel}
                      </span>
                      {isCurrent && (
                        <span className="rounded bg-sky-600 px-1 py-px text-[8.5px] font-bold text-white">
                          NOW
                        </span>
                      )}
                      {!isCurrent && isRec && (
                        <span className="rounded bg-emerald-600 px-1 py-px text-[8.5px] font-bold text-white">
                          BEST
                        </span>
                      )}
                    </div>
                    {/* Vertical bar chart column */}
                    <div className="mt-2 flex h-12 w-full items-end justify-center rounded-lg bg-slate-900/[0.04] p-1 dark:bg-white/[0.05]">
                      <div
                        className="w-5 rounded-md transition-all"
                        style={{
                          height: `${Math.max(12, c.score)}%`,
                          backgroundColor: tone.barFill,
                        }}
                      />
                    </div>
                    <span className={`font-mono-tabular mt-1.5 text-[10.5px] font-bold ${tone.textClass}`}>
                      {c.score}/100
                    </span>
                    <span className="font-mono-tabular text-[9.5px] text-slate-500 dark:text-slate-400">
                      {c.neighborCount} AP{c.neighborCount === 1 ? '' : 's'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export const WifiChannelAnalyzer: React.FC<WifiChannelAnalyzerProps> = ({
  settings,
  wifiData,
  locked,
  onApplied,
}) => {
  const [band, setBand] = useState<WifiBand>('2.4G')
  const [includeDfs, setIncludeDfs] = useState(false)
  const [scan, setScan] = useState<WifiChannelScanResponse | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [backendUnsupported, setBackendUnsupported] = useState(false)
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [selectedChannelByBand, setSelectedChannelByBand] = useState<Partial<Record<WifiBand, number>>>({})
  const [selectedWidthByBand, setSelectedWidthByBand] = useState<Partial<Record<WifiBand, WifiChannelWidth>>>({})

  const [neighborsOpen, setNeighborsOpen] = useState(true)
  const [neighborQuery, setNeighborQuery] = useState('')

  const [confirmApply, setConfirmApply] = useState<PendingChannelApply | null>(null)
  const [skipRollback, setSkipRollback] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)

  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - nowMs) / 1000))

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return
    const timer = setInterval(() => setNowMs(Date.now()), 500)
    return () => clearInterval(timer)
  }, [cooldownUntil])

  const radiosByBand = useMemo(() => {
    const map: Partial<Record<WifiBand, WifiOverviewResponse['radios'][number]>> = {}
    for (const r of wifiData.radios) map[r.band] = r
    return map
  }, [wifiData.radios])

  const evaluated24 = useMemo(
    () =>
      evaluateBandRf(
        '2.4G',
        radiosByBand['2.4G'],
        scan?.neighbors ?? [],
        false,
        scan?.bands.find((b) => b.band === '2.4G')
      ),
    [radiosByBand, scan]
  )

  const evaluated5 = useMemo(
    () =>
      evaluateBandRf(
        '5G',
        radiosByBand['5G'],
        scan?.neighbors ?? [],
        includeDfs,
        scan?.bands.find((b) => b.band === '5G')
      ),
    [radiosByBand, scan, includeDfs]
  )

  const activeEval = band === '5G' ? evaluated5 : evaluated24
  const activeRadio = radiosByBand[band]
  const selectedChannel = selectedChannelByBand[band] ?? activeEval.recommendedChannel
  const selectedChannelRow = activeEval.channels.find((c) => c.channel === selectedChannel)
  const availableWidths: WifiChannelWidth[] =
    band === '2.4G'
      ? ['auto', '20', '40']
      : selectedChannel === 165
        ? ['auto', '20']
        : ['auto', '20', '40', '80']
  const rawWidth = selectedWidthByBand[band] ?? activeEval.recommendedWidth
  const selectedWidth: WifiChannelWidth = availableWidths.includes(rawWidth) ? rawWidth : 'auto'

  const runScan = async () => {
    setScanning(true)
    setScanError(null)
    setBackendUnsupported(false)
    const res = await scanWifiChannels(settings, { band: 'all', includeDfs })
    setScanning(false)
    if (res.ok && res.data) {
      setScan(res.data)
      setSelectedChannelByBand({})
      const cd = res.data.cooldownRemainingSec ?? res.data.cooldownSec ?? 15
      if (cd > 0) {
        setNowMs(Date.now())
        setCooldownUntil(Date.now() + cd * 1000)
      }
      return
    }
    if (res.unsupported) {
      setBackendUnsupported(true)
    }
    setScanError(res.error || 'Unable to scan Wi-Fi environment.')
  }

  const loadSimulatedPreview = () => {
    setScanError(null)
    setScan(buildSimulatedChannelScan(wifiData.radios))
    setSelectedChannelByBand({})
  }

  const openSingleApply = (targetChannel: number, targetWidth: WifiChannelWidth) => {
    const chInfo = activeEval.channels.find((c) => c.channel === targetChannel)
    setSkipRollback(false)
    setApplyError(null)
    setConfirmApply({
      title: `Switch ${bandLabel(band)} to Channel ${targetChannel}?`,
      items: [
        {
          radioId: activeEval.radioId,
          band,
          fromChannel: activeEval.activeChannel,
          toChannel: targetChannel,
          bandwidth: targetWidth,
          isDfs: Boolean(chInfo?.dfs),
        },
      ],
    })
  }

  const bothNeedOptimization =
    scan !== null &&
    evaluated24.recommendedChannel !== evaluated24.activeChannel &&
    evaluated5.recommendedChannel !== evaluated5.activeChannel

  const openOptimizeBoth = () => {
    const ch5Info = evaluated5.channels.find((c) => c.channel === evaluated5.recommendedChannel)
    setSkipRollback(false)
    setApplyError(null)
    setConfirmApply({
      title: 'Optimize both 2.4 GHz & 5 GHz channels?',
      items: [
        {
          radioId: evaluated24.radioId,
          band: '2.4G',
          fromChannel: evaluated24.activeChannel,
          toChannel: evaluated24.recommendedChannel,
          bandwidth: selectedWidthByBand['2.4G'] ?? evaluated24.recommendedWidth,
          isDfs: false,
        },
        {
          radioId: evaluated5.radioId,
          band: '5G',
          fromChannel: evaluated5.activeChannel,
          toChannel: evaluated5.recommendedChannel,
          bandwidth: selectedWidthByBand['5G'] ?? evaluated5.recommendedWidth,
          isDfs: Boolean(ch5Info?.dfs),
        },
      ],
    })
  }

  const executeApply = async () => {
    if (!confirmApply) return
    setApplying(true)
    setApplyError(null)

    const changes: ApplyWifiChannelItem[] = confirmApply.items.map((item) => ({
      radioId: item.radioId,
      band: item.band,
      channel: item.toChannel,
      bandwidth: item.bandwidth,
    }))

    let res = await applyWifiChannel(settings, {
      changes,
      skipRollback: skipRollback || undefined,
    })

    // Graceful fallback to existing saveWifiRadio endpoint if router hasn't been redeployed with apply_wifi_channel yet
    if (!res.ok && res.unsupported && confirmApply.items.length === 1) {
      const only = confirmApply.items[0]
      const radio = radiosByBand[only.band]
      if (radio) {
        res = await saveWifiRadio(settings, {
          radioId: radio.id,
          mode: radio.mode,
          channel: only.toChannel,
          bandwidth: only.bandwidth,
          txPowerPreset: radio.txPowerPreset,
          skipRollback: skipRollback || undefined,
        })
      }
    }

    setApplying(false)
    if (res.ok) {
      setConfirmApply(null)
      onApplied(res)
    } else {
      setApplyError(res.error || 'Failed to apply channel change.')
    }
  }

  const filteredNeighbors = useMemo(() => {
    const q = neighborQuery.trim().toLowerCase()
    return (scan?.neighbors ?? [])
      .filter((n) => n.band === band)
      .filter((n) => {
        if (!q) return true
        return (
          n.ssid.toLowerCase().includes(q) ||
          n.bssid.toLowerCase().includes(q) ||
          String(n.channel).includes(q) ||
          n.encryption.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.rssiDbm - a.rssiDbm)
  }, [scan, band, neighborQuery])

  const currentTone = congestionTone(activeEval.currentScore)
  const recTone = congestionTone(activeEval.recommendedScore)
  const isAlreadyOptimal = activeEval.recommendedChannel === activeEval.activeChannel
  const canApplySelected =
    selectedChannel !== activeEval.activeChannel ||
    (selectedWidth !== 'auto' && Number(selectedWidth) !== activeEval.activeWidthMhz) ||
    selectedWidth !== activeEval.configuredWidth

  return (
    <div className="space-y-4">
      {/* Scanner Header & Controls */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Channel Analyzer &amp; RF Optimization
              </h3>
              {scan?.simulated && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  Simulated preview
                </span>
              )}
              {scan && !scan.simulated && (
                <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Clock className="h-3 w-3" />
                  Scanned {formatScanTime(scan.scannedAt)}
                  {scan.cached ? ' (cached)' : ''}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Run an on-demand local RF survey from your RG-MA3063 radios to detect neighbor interference and switch to the cleanest channel in one click.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Band Toggle */}
            <div
              className="inline-flex rounded-xl bg-slate-900/[0.06] p-1 dark:bg-white/[0.08]"
              role="tablist"
              aria-label="RF Analyzer band"
            >
              {(['2.4G', '5G'] as const).map((b) => {
                const active = band === b
                const count = (scan?.neighbors ?? []).filter((n) => n.band === b).length
                return (
                  <button
                    key={b}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setBand(b)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {bandLabel(b)}
                    {scan && (
                      <span className="font-mono-tabular rounded bg-slate-900/[0.07] px-1.5 py-px text-[10px] dark:bg-white/10">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              className={PRIMARY}
              disabled={scanning || locked || cooldownLeft > 0}
              onClick={() => void runScan()}
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
              {scanning
                ? 'Scanning...'
                : cooldownLeft > 0
                  ? `Scan (${cooldownLeft}s)`
                  : scan
                    ? 'Rescan RF'
                    : 'Scan Environment'}
            </button>
          </div>
        </div>

        {/* 5 GHz DFS Opt-in + Quick Radio Status */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-white/10">
          <div className="font-mono-tabular flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-sky-500" />
              Active: <strong className="text-slate-900 dark:text-white">Ch {activeEval.activeChannel}</strong>
              {activeEval.configuredChannel === 'auto' ? ' (auto)' : ''}
            </span>
            <span>
              Width: <strong className="text-slate-900 dark:text-white">{activeEval.activeWidthMhz} MHz</strong>
            </span>
            <span>
              Country: <strong className="text-slate-900 dark:text-white">{activeRadio?.country ?? '—'}</strong>
            </span>
            {activeEval.engine && !scan?.simulated && (
              <span className="text-[11px] text-slate-400">via {activeEval.engine}</span>
            )}
          </div>

          {band === '5G' && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-sky-600"
                checked={includeDfs}
                onChange={(e) => setIncludeDfs(e.target.checked)}
              />
              Include DFS channels (52–144, 60–600s radar wait)
            </label>
          )}
        </div>
      </section>

      {/* Error / Outdated Backend Notice with Instant Preview Option */}
      {scanError && (
        <section className="rounded-3xl border border-amber-400/45 bg-amber-500/10 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-100">
                <p className="font-semibold">{scanError}</p>
                {backendUnsupported && (
                  <p className="mt-1 text-amber-800/90 dark:text-amber-200/90">
                    The router does not have the new <code className="font-mono-tabular">scan_wifi_channels</code> endpoint deployed yet. You can preview the analyzer with simulated data now, or deploy the updated OpenWrt scripts when ready.
                  </p>
                )}
              </div>
            </div>
            <button type="button" className={SECONDARY} onClick={loadSimulatedPreview}>
              <Sparkles className="h-3.5 w-3.5" />
              Preview with sample RF data
            </button>
          </div>
        </section>
      )}

      {(scan?.warnings ?? []).map((w) => (
        <p
          key={w}
          className="flex items-start gap-2 rounded-2xl bg-amber-500/12 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200"
        >
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {w}
        </p>
      ))}

      {/* Empty Initial Prompt (On-Demand — Never Auto-Polls) */}
      {!scan && !scanning && !scanError && (
        <section className="glass-panel flex flex-col items-center gap-3 rounded-3xl px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <Radar className="h-6 w-6" />
          </span>
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Ready to scan nearby 2.4 GHz &amp; 5 GHz networks
            </h4>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Scanning runs on demand with a 15-second cooldown lock so it never disrupts active Wi-Fi clients with background polling.
            </p>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={PRIMARY} disabled={locked} onClick={() => void runScan()}>
              <Radar className="h-4 w-4" />
              Scan Environment
            </button>
            <button type="button" className={SECONDARY} onClick={loadSimulatedPreview}>
              <Sparkles className="h-3.5 w-3.5" />
              Preview sample chart
            </button>
          </div>
        </section>
      )}

      {/* Smart Recommendation & 1-Click Optimization Card */}
      {scan && (
        <>
          <section className="glass-panel rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    <Sparkles className="h-3 w-3" />
                    RF Recommendation · {bandLabel(band)}
                  </span>
                  <span className={`font-mono-tabular rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${currentTone.pillClass}`}>
                    Current Ch {activeEval.activeChannel}: {activeEval.currentScore}/100 ({currentTone.label})
                  </span>
                  {!isAlreadyOptimal && (
                    <span className={`font-mono-tabular rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${recTone.pillClass}`}>
                      Best Ch {activeEval.recommendedChannel}: {activeEval.recommendedScore}/100 ({recTone.label})
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {isAlreadyOptimal ? (
                    <>
                      Current <strong>Channel {activeEval.activeChannel}</strong> is already the cleanest option on {bandLabel(band)} ({activeEval.currentNeighborCount} co-channel AP{activeEval.currentNeighborCount === 1 ? '' : 's'}, congestion {activeEval.currentScore}/100).
                    </>
                  ) : (
                    <>
                      Current <strong>Ch {activeEval.activeChannel}</strong> has{' '}
                      <strong>
                        {activeEval.currentNeighborCount} neighbor{activeEval.currentNeighborCount === 1 ? '' : 's'}
                      </strong>
                      {activeEval.currentMaxRssiDbm ? ` (${activeEval.currentMaxRssiDbm} dBm max)` : ''} → Recommended:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        Ch {activeEval.recommendedChannel}
                      </strong>{' '}
                      (Congestion {activeEval.recommendedScore}/100).
                    </>
                  )}
                </p>
              </div>

              {/* Channel Width Selector + Apply Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Width</span>
                  <select
                    aria-label="Target channel width"
                    className="bg-transparent pr-1 text-xs font-semibold text-slate-900 outline-none dark:text-white"
                    value={selectedWidth}
                    onChange={(e) =>
                      setSelectedWidthByBand((prev) => ({
                        ...prev,
                        [band]: e.target.value as WifiChannelWidth,
                      }))
                    }
                  >
                    {availableWidths.map((w) => (
                      <option key={w} value={w} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                        {w === 'auto' ? 'Auto' : `${w} MHz`}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className={PRIMARY}
                  disabled={locked || !canApplySelected}
                  onClick={() => openSingleApply(selectedChannel, selectedWidth)}
                >
                  <Zap className="h-3.5 w-3.5" />
                  {selectedChannel === activeEval.recommendedChannel && !isAlreadyOptimal
                    ? `1-Click Optimize (Ch ${selectedChannel})`
                    : `Apply Ch ${selectedChannel}`}
                </button>

                {bothNeedOptimization && (
                  <button
                    type="button"
                    className={SECONDARY}
                    disabled={locked}
                    onClick={openOptimizeBoth}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    Optimize Both ({evaluated24.recommendedChannel} &amp; {evaluated5.recommendedChannel})
                  </button>
                )}
              </div>
            </div>

            {selectedChannelRow && selectedChannel !== activeEval.recommendedChannel && (
              <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                Selected custom target: <strong className="text-slate-800 dark:text-slate-200">Channel {selectedChannel}</strong> · Congestion{' '}
                <span className="font-mono-tabular font-semibold">{selectedChannelRow.score}/100</span> · {selectedChannelRow.neighborCount} direct APs, {selectedChannelRow.overlapCount} overlapping
                {selectedChannelRow.dfs ? ' · DFS radar channel' : ''}.
              </p>
            )}
          </section>

          {/* Visual Spectrum / Channel Congestion Chart */}
          <section className="glass-panel rounded-3xl p-4 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {band === '2.4G' ? '2.4 GHz Spectrum & Channel Overlap (Ch 1–13)' : '5 GHz Channel Utilization (UNII-1 / DFS / UNII-3)'}
                </h4>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {band === '2.4G'
                    ? 'Blue dots mark non-overlapping channels (1, 6, 11). Click any channel tile below to pick a custom target.'
                    : 'Click any channel column to select it as your target. Non-DFS channels are preferred by default.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Clean (0–30)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Moderate (31–62)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Congested (63+)
                </span>
              </div>
            </div>

            {band === '2.4G' ? (
              <Spectrum24Chart
                channels={activeEval.channels}
                neighbors={scan.neighbors}
                activeChannel={activeEval.activeChannel}
                recommendedChannel={activeEval.recommendedChannel}
                selectedChannel={selectedChannel}
                onSelectChannel={(ch) => setSelectedChannelByBand((prev) => ({ ...prev, '2.4G': ch }))}
              />
            ) : (
              <Spectrum5Chart
                channels={activeEval.channels}
                activeChannel={activeEval.activeChannel}
                recommendedChannel={activeEval.recommendedChannel}
                selectedChannel={selectedChannel}
                includeDfs={includeDfs}
                onSelectChannel={(ch) => setSelectedChannelByBand((prev) => ({ ...prev, '5G': ch }))}
              />
            )}
          </section>

          {/* Expandable Neighbor AP Table */}
          <section className="glass-panel overflow-hidden rounded-3xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-4 py-3.5 dark:border-white/10 sm:px-5">
              <button
                type="button"
                onClick={() => setNeighborsOpen((v) => !v)}
                className="flex items-center gap-2 text-left"
              >
                {neighborsOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Neighbor Access Points ({bandLabel(band)})
                </h4>
                <span className="font-mono-tabular rounded-full bg-slate-900/[0.06] px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  {filteredNeighbors.length}
                </span>
              </button>

              {neighborsOpen && (
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={neighborQuery}
                    onChange={(e) => setNeighborQuery(e.target.value)}
                    placeholder="Filter SSID, MAC, Ch..."
                    className="w-full rounded-xl border border-slate-200/90 bg-white/80 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            {neighborsOpen && (
              filteredNeighbors.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No neighboring access points detected on {bandLabel(band)}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:border-white/10">
                        <th className="px-4 py-2.5 sm:px-5">SSID / BSSID</th>
                        <th className="px-3 py-2.5">Channel</th>
                        <th className="px-3 py-2.5">Signal (RSSI)</th>
                        <th className="px-3 py-2.5">Security</th>
                        <th className="px-4 py-2.5 text-right sm:px-5">Impact vs Ch {activeEval.activeChannel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.07]">
                      {filteredNeighbors.map((n) => {
                        const sig = rssiQuality(n.rssiDbm)
                        const overlap = classifyNeighborOverlap(n, activeEval.activeChannel)
                        return (
                          <tr
                            key={`${n.bssid}-${n.channel}`}
                            className="transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]"
                          >
                            <td className="px-4 py-2.5 sm:px-5">
                              <div className="flex items-center gap-2">
                                <Wifi className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <div className="min-w-0">
                                  <div className="truncate font-semibold text-slate-900 dark:text-white">
                                    {n.ssid || (
                                      <span className="italic text-slate-400">Hidden Network</span>
                                    )}
                                  </div>
                                  <div className="font-mono-tabular text-[10.5px] text-slate-400">
                                    {n.bssid}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="font-mono-tabular px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                              Ch {n.channel}
                              <span className="ml-1.5 rounded bg-slate-900/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-300">
                                {n.widthMhz} MHz
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                                  <div
                                    className="h-full rounded-full bg-sky-500"
                                    style={{ width: `${sig.barPercent}%` }}
                                  />
                                </div>
                                <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                                  {n.rssiDbm} dBm
                                </span>
                                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${sig.tone}`}>
                                  {sig.label}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/[0.05] px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                <Shield className="h-3 w-3 text-slate-400" />
                                {n.encryption}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right sm:px-5">
                              {overlap === 'co-channel' ? (
                                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                                  Co-channel
                                </span>
                              ) : overlap === 'overlapping' ? (
                                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200">
                                  Overlapping
                                </span>
                              ) : (
                                <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Clear
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </section>
        </>
      )}

      {/* Channel Apply Confirmation Modal */}
      {confirmApply && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => {
            if (!applying) setConfirmApply(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={confirmApply.title}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl shadow-2xl sm:rounded-3xl"
          >
            <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
              <div className="min-w-0">
                <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                  {confirmApply.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Wi-Fi radios will briefly restart (10–20 seconds). Wired LAN and WAN stay connected.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={applying}
                onClick={() => setConfirmApply(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/[0.06] dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-4 sm:px-6">
              <div className="glass-inset space-y-2 rounded-2xl p-3.5 text-xs">
                {confirmApply.items.map((it) => (
                  <div key={it.radioId} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {bandLabel(it.band)} Radio
                    </span>
                    <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-300">
                      Ch {it.fromChannel} → Ch {it.toChannel} ({it.bandwidth === 'auto' ? 'Auto' : `${it.bandwidth} MHz`})
                    </span>
                  </div>
                ))}
              </div>

              {confirmApply.items.some((i) => i.isDfs) && (
                <p className="rounded-2xl bg-amber-500/12 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-100">
                  A DFS radar channel is selected. 5 GHz will stay off for 60–600 seconds during mandatory CAC radar checks before coming back online.
                </p>
              )}

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${
                  skipRollback
                    ? 'border-amber-400/50 bg-amber-500/10'
                    : 'border-slate-200/80 bg-white/50 dark:border-white/10 dark:bg-white/[0.03]'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
                  checked={skipRollback}
                  disabled={applying}
                  onChange={(e) => setSkipRollback(e.target.checked)}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Apply immediately (skip 90s rollback)
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                    {skipRollback
                      ? 'Rollback disabled: channel change will be committed immediately without the 90s confirmation window.'
                      : 'Off by default (safe mode): reverts automatically after 90s unless you click Keep change.'}
                  </span>
                </span>
              </label>

              {applyError && (
                <p role="alert" className="rounded-2xl bg-rose-500/12 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
                  {applyError}
                </p>
              )}
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-slate-200/70 px-5 py-4 dark:border-white/10 sm:px-6">
              <button
                type="button"
                className={SECONDARY}
                disabled={applying}
                onClick={() => setConfirmApply(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={PRIMARY}
                disabled={applying}
                onClick={() => void executeApply()}
              >
                {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Apply Channel
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
