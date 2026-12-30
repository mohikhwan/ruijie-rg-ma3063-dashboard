import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  HardDrive,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  TrendingUp,
  Users,
  Wifi,
  Cable,
} from 'lucide-react'
import type {
  ClientTrafficEntry,
  ClientTrafficPeriod,
  DashboardSettings,
  TrafficHistoryResponse,
  TrafficQuotaConfig,
} from '../types/dashboard'
import {
  fetchTrafficHistory,
  resetTrafficHistory,
  saveTrafficQuota,
} from '../services/api'
import { generateFallbackTrafficHistory } from '../services/mockData'
import { getClientDisplayName, resolveClientIcon } from '../utils/deviceIcons'
import { formatBytes } from '../utils/format'
import { StackedTrafficBarChart, type TrafficBarPoint } from './Charts'

interface TrafficHistoryCardProps {
  settings: DashboardSettings
  searchQuery?: string
}

type WanChartMode = 'daily' | 'monthly'
type ClientFilterMode = 'all' | 'online' | 'wifi' | 'lan'
type ClientSortField = 'client' | 'rx' | 'tx' | 'total' | 'share'
type SortDirection = 'asc' | 'desc'

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const m = Number(parts[1]) - 1
  const d = Number(parts[2])
  return `${MONTH_NAMES_SHORT[m] ?? parts[1]} ${d}`
}

function formatShortMonthLabel(isoMonth: string): string {
  const parts = isoMonth.split('-')
  if (parts.length !== 2) return isoMonth
  const m = Number(parts[1]) - 1
  return `${MONTH_NAMES_SHORT[m] ?? parts[1]} '${parts[0].slice(2)}`
}

function formatFullMonthLabel(isoMonth: string): string {
  const parts = isoMonth.split('-')
  if (parts.length !== 2) return isoMonth
  const m = Number(parts[1]) - 1
  return `${MONTH_NAMES_SHORT[m] ?? parts[1]} ${parts[0]}`
}

function escapeCsvField(val: string | number | undefined): string {
  const str = String(val ?? '')
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const lines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map((r) => r.map(escapeCsvField).join(',')),
  ]
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const TrafficHistoryCard: React.FC<TrafficHistoryCardProps> = ({
  settings,
  searchQuery = '',
}) => {
  const [data, setData] = useState<TrafficHistoryResponse>(() => generateFallbackTrafficHistory())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // WAN section state
  const [chartMode, setChartMode] = useState<WanChartMode>('daily')
  const [showQuotaEditor, setShowQuotaEditor] = useState(false)
  const [quotaDraft, setQuotaDraft] = useState<TrafficQuotaConfig>(data.quota)
  const [quotaUnit, setQuotaUnit] = useState<'GB' | 'TB'>(
    data.quota.monthlyLimitGb >= 1024 && data.quota.monthlyLimitGb % 1024 === 0 ? 'TB' : 'GB'
  )
  const [quotaInputVal, setQuotaInputVal] = useState<string>(
    data.quota.monthlyLimitGb >= 1024 && data.quota.monthlyLimitGb % 1024 === 0
      ? String(data.quota.monthlyLimitGb / 1024)
      : String(data.quota.monthlyLimitGb)
  )
  const [savingQuota, setSavingQuota] = useState(false)
  const [quotaNotice, setQuotaNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [confirmResetScope, setConfirmResetScope] = useState<'all' | 'wan' | 'clients' | null>(null)
  const [resetting, setResetting] = useState(false)

  // Per-client section state
  const [clientPeriod, setClientPeriod] = useState<ClientTrafficPeriod>('daily')
  const [clientFilter, setClientFilter] = useState<ClientFilterMode>('all')
  const [localClientSearch, setLocalClientSearch] = useState('')
  const [clientSort, setClientSort] = useState<ClientSortField>('total')
  const [clientSortDir, setClientSortDir] = useState<SortDirection>('desc')

  const syncQuotaEditorFromData = useCallback((q: TrafficQuotaConfig) => {
    setQuotaDraft(q)
    const isExactTb = q.monthlyLimitGb >= 1024 && q.monthlyLimitGb % 1024 === 0
    setQuotaUnit(isExactTb ? 'TB' : 'GB')
    setQuotaInputVal(isExactTb ? String(q.monthlyLimitGb / 1024) : String(q.monthlyLimitGb))
  }, [])

  const loadHistory = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true)
      const next = await fetchTrafficHistory(settings)
      setData(next)
      syncQuotaEditorFromData(next.quota)
      setLoading(false)
      setRefreshing(false)
    },
    [settings, syncQuotaEditorFromData]
  )

  useEffect(() => {
    void loadHistory(false)
    const timer = setInterval(() => {
      void loadHistory(false)
    }, 60_000)
    return () => clearInterval(timer)
  }, [loadHistory])

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault()
    const numVal = Number(quotaInputVal)
    if (!Number.isFinite(numVal) || numVal <= 0) {
      setQuotaNotice({ tone: 'err', text: 'Enter a valid FUP quota limit greater than 0.' })
      return
    }
    const monthlyLimitGb = Math.round((quotaUnit === 'TB' ? numVal * 1024 : numVal) * 10) / 10
    if (monthlyLimitGb < 1 || monthlyLimitGb > 1_000_000) {
      setQuotaNotice({ tone: 'err', text: 'Monthly FUP cap must be between 1 GB and 1,000 TB.' })
      return
    }
    const resetDay = Math.max(1, Math.min(28, Math.floor(quotaDraft.resetDay || 1)))
    const warnPercent = Math.max(50, Math.min(99, Math.floor(quotaDraft.warnPercent || 80)))
    const payload: TrafficQuotaConfig = {
      ...quotaDraft,
      monthlyLimitGb,
      resetDay,
      warnPercent,
    }
    setSavingQuota(true)
    setQuotaNotice(null)
    const res = await saveTrafficQuota(settings, payload, data.source === 'fallback')
    if (res.ok) {
      await loadHistory(false)
      setQuotaNotice({
        tone: 'ok',
        text:
          data.source === 'fallback'
            ? 'FUP quota updated in local preview mode.'
            : 'ISP FUP quota saved to router & synced with 24/7 alert monitor.',
      })
      setShowQuotaEditor(false)
    } else {
      setQuotaNotice({ tone: 'err', text: res.error || 'Failed to save FUP quota.' })
    }
    setSavingQuota(false)
  }

  const handleConfirmReset = async () => {
    if (!confirmResetScope) return
    setResetting(true)
    setQuotaNotice(null)
    const res = await resetTrafficHistory(settings, confirmResetScope, data.source === 'fallback')
    if (res.ok) {
      await loadHistory(false)
      setQuotaNotice({
        tone: 'ok',
        text: `Cleared ${
          confirmResetScope === 'all'
            ? 'WAN & per-client'
            : confirmResetScope === 'wan'
              ? 'WAN'
              : 'per-client'
        } bandwidth history (FUP quota settings preserved).`,
      })
    } else {
      setQuotaNotice({ tone: 'err', text: res.error || 'Failed to reset traffic history.' })
    }
    setResetting(false)
    setConfirmResetScope(null)
  }

  const chartPoints: TrafficBarPoint[] = useMemo(() => {
    if (chartMode === 'daily') {
      return data.daily.map((d) => ({
        key: d.date,
        label: formatShortDateLabel(d.date),
        fullLabel: d.date,
        rxBytes: d.rxBytes,
        txBytes: d.txBytes,
      }))
    }
    return data.monthly.map((m) => ({
      key: m.month,
      label: formatShortMonthLabel(m.month),
      fullLabel: formatFullMonthLabel(m.month),
      rxBytes: m.rxBytes,
      txBytes: m.txBytes,
    }))
  }, [chartMode, data.daily, data.monthly])

  const handleExportWanCsv = () => {
    const todayTag = data.clientAccounting.dailyDate || new Date().toISOString().slice(0, 10)
    if (chartMode === 'daily') {
      downloadCsvFile(
        `ruijie-wan-daily-${todayTag}.csv`,
        ['Date', 'Download (Bytes)', 'Upload (Bytes)', 'Total (Bytes)', 'Download (GB)', 'Upload (GB)', 'Total (GB)'],
        data.daily.map((d) => {
          const total = d.rxBytes + d.txBytes
          return [
            d.date,
            d.rxBytes,
            d.txBytes,
            total,
            (d.rxBytes / 1073741824).toFixed(3),
            (d.txBytes / 1073741824).toFixed(3),
            (total / 1073741824).toFixed(3),
          ]
        })
      )
    } else {
      downloadCsvFile(
        `ruijie-wan-monthly-${todayTag}.csv`,
        ['Month', 'Download (Bytes)', 'Upload (Bytes)', 'Total (Bytes)', 'Download (GB)', 'Upload (GB)', 'Total (GB)'],
        data.monthly.map((m) => {
          const total = m.rxBytes + m.txBytes
          return [
            m.month,
            m.rxBytes,
            m.txBytes,
            total,
            (m.rxBytes / 1073741824).toFixed(3),
            (m.txBytes / 1073741824).toFixed(3),
            (total / 1073741824).toFixed(3),
          ]
        })
      )
    }
  }

  // Per-client list for selected period
  const periodClients = useMemo<ClientTrafficEntry[]>(() => {
    return data.clients[clientPeriod] ?? []
  }, [data.clients, clientPeriod])

  const periodGrandTotalBytes = useMemo(
    () => periodClients.reduce((acc, c) => acc + c.totalBytes, 0),
    [periodClients]
  )

  const filteredAndSortedClients = useMemo(() => {
    const q = (localClientSearch.trim() || searchQuery.trim()).toLowerCase()
    const filtered = periodClients.filter((c) => {
      if (clientFilter === 'online' && !c.active) return false
      if (clientFilter === 'wifi' && c.connectionType !== 'wifi') return false
      if (clientFilter === 'lan' && c.connectionType !== 'lan') return false
      if (!q) return true
      return (
        c.hostname.toLowerCase().includes(q) ||
        (c.alias ?? '').toLowerCase().includes(q) ||
        c.ip.includes(q) ||
        c.mac.toLowerCase().includes(q) ||
        (c.band ?? '').toLowerCase().includes(q)
      )
    })

    const factor = clientSortDir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      let cmp = 0
      switch (clientSort) {
        case 'client':
          cmp = getClientDisplayName(a).localeCompare(getClientDisplayName(b), undefined, {
            sensitivity: 'base',
            numeric: true,
          })
          break
        case 'rx':
          cmp = a.rxBytes - b.rxBytes
          break
        case 'tx':
          cmp = a.txBytes - b.txBytes
          break
        case 'share':
          cmp = a.sharePercent - b.sharePercent
          break
        case 'total':
        default:
          cmp = a.totalBytes - b.totalBytes
          break
      }
      if (cmp === 0) return b.totalBytes - a.totalBytes
      return cmp * factor
    })
  }, [periodClients, clientFilter, localClientSearch, searchQuery, clientSort, clientSortDir])

  const handleToggleClientSort = (field: ClientSortField) => {
    if (clientSort === field) {
      setClientSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setClientSort(field)
      setClientSortDir(field === 'client' ? 'asc' : 'desc')
    }
  }

  const handleExportClientsCsv = () => {
    const dateTag = data.clientAccounting.dailyDate || new Date().toISOString().slice(0, 10)
    downloadCsvFile(
      `ruijie-clients-${clientPeriod}-${dateTag}.csv`,
      [
        'Rank',
        'Period',
        'Display Name',
        'Hostname',
        'MAC',
        'IP',
        'Connection',
        'Status',
        'Download (Bytes)',
        'Upload (Bytes)',
        'Total (Bytes)',
        'Total Formatted',
        'Share (%)',
      ],
      filteredAndSortedClients.map((c, idx) => [
        idx + 1,
        clientPeriod,
        getClientDisplayName(c),
        c.hostname,
        c.mac,
        c.ip,
        c.connectionType === 'wifi'
          ? `WiFi ${c.band || ''}`.trim()
          : c.connectionType === 'lan'
            ? `LAN${c.port ? ` P${c.port}` : ''}`
            : 'Unknown',
        c.active ? 'Online' : 'Idle',
        c.rxBytes,
        c.txBytes,
        c.totalBytes,
        formatBytes(c.totalBytes),
        c.sharePercent.toFixed(1),
      ])
    )
  }

  const { summary, quota, clientAccounting } = data
  const limitBytes = quota.monthlyLimitGb * 1073741824
  const remainingBytes = Math.max(0, limitBytes - summary.cycleTotalBytes)
  const daysRemaining = Math.max(0, summary.totalDays - summary.daysElapsed)
  const quotaClampedPct = Math.min(100, Math.max(0, summary.quotaPercent))
  const isCriticalQuota = quota.enabled && summary.quotaPercent >= 95
  const isWarnQuota = quota.enabled && summary.quotaPercent >= quota.warnPercent && !isCriticalQuota
  const isProjectedOver = quota.enabled && summary.projectedBytes > limitBytes

  const clientPeriodLabel =
    clientPeriod === 'daily'
      ? `Today · ${clientAccounting.dailyDate}`
      : clientPeriod === 'weekly'
        ? `Rolling Last 7 Days · ${formatShortDateLabel(clientAccounting.weeklyRange.start)} – ${formatShortDateLabel(clientAccounting.weeklyRange.end)}`
        : `This Month · ${formatFullMonthLabel(clientAccounting.monthlyMonth)}`

  const topConsumer = periodClients[0]

  const renderClientSortBtn = (label: string, field: ClientSortField, alignRight = false) => {
    const active = clientSort === field
    return (
      <button
        type="button"
        onClick={() => handleToggleClientSort(field)}
        className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors ${
          alignRight ? 'justify-end' : ''
        } ${
          active
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
        }`}
      >
        <span>{label}</span>
        {active ? (
          clientSortDir === 'asc' ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-50" />
        )}
      </button>
    )
  }

  return (
    <div className="space-y-4">
      {/* CARD A: WAN Bandwidth Usage History & ISP FUP Quota Tracker (#18) */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  WAN Bandwidth Usage History &amp; ISP FUP Quota
                </h3>
                <span className="font-mono-tabular rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  {data.wanDevice}
                </span>
                {data.source === 'fallback' && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    Demo Preview
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reboot &amp; PPPoE-safe accounting · RAM delta staging with 2h NAND-friendly flush
                {data.lastFlushedAt ? (
                  <>
                    {' '}· Flushed <span className="font-mono-tabular">{data.lastFlushedAt}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadHistory(true)}
              title="Refresh traffic history"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-sky-400/50 hover:text-sky-600 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQuotaEditor((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showQuotaEditor
                  ? 'border-sky-500/50 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200/80 bg-white/80 text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Configure Quota
            </button>

            <button
              type="button"
              onClick={handleExportWanCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-400/50 hover:text-emerald-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>

            {confirmResetScope ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs">
                <span className="font-medium text-rose-700 dark:text-rose-300">Reset:</span>
                <select
                  value={confirmResetScope}
                  onChange={(e) =>
                    setConfirmResetScope(e.target.value as 'all' | 'wan' | 'clients')
                  }
                  aria-label="Reset scope"
                  className="rounded-lg border border-rose-500/25 bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 outline-none dark:bg-slate-900 dark:text-rose-300"
                >
                  <option value="all">All</option>
                  <option value="wan">WAN only</option>
                  <option value="clients">Clients only</option>
                </select>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleConfirmReset()}
                  className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {resetting ? 'Resetting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetScope(null)}
                  className="rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-900/5"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetScope('all')}
                title="Reset stored WAN & per-client traffic history"
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/20 bg-rose-500/[0.07] px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {quotaNotice && (
          <div
            className={`mt-3.5 flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-medium ${
              quotaNotice.tone === 'ok'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
            }`}
          >
            {quotaNotice.tone === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{quotaNotice.text}</span>
          </div>
        )}

        {/* Summary KPI Strip (4 Tiles) */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Today&apos;s Usage</span>
              <Calendar className="h-3.5 w-3.5 text-sky-500" />
            </div>
            <div className="font-mono-tabular mt-1.5 text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
              {loading ? '—' : formatBytes(summary.todayTotalBytes)}
            </div>
            <div className="font-mono-tabular mt-1 flex items-center gap-2 text-[10.5px] text-slate-400">
              <span className="text-sky-600 dark:text-sky-400">
                ↓ {formatBytes(summary.todayRxBytes, 1)}
              </span>
              <span className="text-indigo-600 dark:text-indigo-400">
                ↑ {formatBytes(summary.todayTxBytes, 1)}
              </span>
            </div>
          </div>

          <div className="glass-inset rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Billing Cycle Total</span>
              <HardDrive className="h-3.5 w-3.5 text-indigo-500" />
            </div>
            <div className="font-mono-tabular mt-1.5 text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
              {loading ? '—' : formatBytes(summary.cycleTotalBytes)}
            </div>
            <div className="font-mono-tabular mt-1 truncate text-[10.5px] text-slate-400">
              {formatShortDateLabel(summary.cycleStart)} – {formatShortDateLabel(summary.cycleEnd)} (
              {summary.daysElapsed}/{summary.totalDays}d)
            </div>
          </div>

          <div className="glass-inset rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Daily Average</span>
              <BarChart3 className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <div className="font-mono-tabular mt-1.5 text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
              {loading ? '—' : formatBytes(summary.dailyAvgBytes)}
            </div>
            <div className="font-mono-tabular mt-1 text-[10.5px] text-slate-400">
              per day · ↓ {formatBytes(summary.cycleRxBytes / Math.max(1, summary.daysElapsed), 1)}
            </div>
          </div>

          <div className="glass-inset rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Projected Cycle</span>
              <TrendingUp
                className={`h-3.5 w-3.5 ${
                  isProjectedOver ? 'text-amber-500' : 'text-violet-500'
                }`}
              />
            </div>
            <div
              className={`font-mono-tabular mt-1.5 text-lg font-bold sm:text-xl ${
                isProjectedOver
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {loading ? '—' : formatBytes(summary.projectedBytes)}
            </div>
            <div className="font-mono-tabular mt-1 text-[10.5px] text-slate-400">
              {quota.enabled
                ? isProjectedOver
                  ? `Exceeds ${formatBytes(limitBytes, 0)} cap`
                  : `Within ${formatBytes(limitBytes, 0)} cap`
                : `${daysRemaining}d left in cycle`}
            </div>
          </div>
        </div>

        {/* ISP FUP Quota Progress Bar */}
        {quota.enabled ? (
          <div className="glass-inset mt-4 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  ISP FUP Quota Usage
                </span>
                <span
                  className={`font-mono-tabular rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    isCriticalQuota
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : isWarnQuota
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {summary.quotaPercent.toFixed(1)}%
                </span>
                {quota.alertEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                    <Bell className="h-2.5 w-2.5 text-amber-500" />
                    Alert at {quota.warnPercent}%
                  </span>
                )}
              </div>
              <div className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200">
                {formatBytes(summary.cycleTotalBytes)} / {formatBytes(limitBytes, 1)}
              </div>
            </div>

            <div className="relative mt-2.5 h-3 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isCriticalQuota
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : isWarnQuota
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                      : 'bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500'
                }`}
                style={{ width: `${quotaClampedPct}%` }}
              />
              {/* Warning threshold marker */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-slate-900/35 dark:bg-white/50"
                style={{ left: `${Math.min(99, Math.max(1, quota.warnPercent))}%` }}
                title={`Warning threshold: ${quota.warnPercent}%`}
              />
            </div>

            <div className="font-mono-tabular mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Remaining: <strong className="text-slate-700 dark:text-slate-200">{formatBytes(remainingBytes)}</strong>
              </span>
              <span>
                Resets day <strong>{quota.resetDay}</strong> · {daysRemaining} day{daysRemaining === 1 ? '' : 's'} remaining
              </span>
            </div>
          </div>
        ) : (
          <div className="glass-inset mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              ISP FUP quota tracking is currently disabled. Set a monthly cap (GB/TB) and billing reset day to monitor usage and receive 24/7 webhook warnings.
            </span>
            <button
              type="button"
              onClick={() => {
                setQuotaDraft((prev) => ({ ...prev, enabled: true }))
                setShowQuotaEditor(true)
              }}
              className="shrink-0 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
            >
              Enable FUP Tracker
            </button>
          </div>
        )}

        {/* Inline Collapsible Quota Configuration Form */}
        {showQuotaEditor && (
          <form
            onSubmit={handleSaveQuota}
            className="mt-4 rounded-2xl border border-sky-400/35 bg-sky-500/[0.04] p-4 dark:border-sky-400/25 dark:bg-sky-500/[0.06]"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  ISP FUP Quota &amp; Billing Cycle Settings
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Saved to router flash and included in JSON Backup &amp; Restore
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={quotaDraft.enabled}
                  onChange={(e) => setQuotaDraft({ ...quotaDraft, enabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-sky-600"
                />
                Enable FUP Cap
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Monthly FUP Cap
                </span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={quotaInputVal}
                    onChange={(e) => setQuotaInputVal(e.target.value)}
                    className="font-mono-tabular w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900/70"
                  />
                  <select
                    value={quotaUnit}
                    onChange={(e) => setQuotaUnit(e.target.value as 'GB' | 'TB')}
                    className="font-mono-tabular rounded-xl border border-slate-200 bg-white/90 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
                  >
                    <option value="GB">GB</option>
                    <option value="TB">TB</option>
                  </select>
                </div>
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Billing Reset Day (1–28)
                </span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={quotaDraft.resetDay}
                  onChange={(e) =>
                    setQuotaDraft({ ...quotaDraft, resetDay: Number(e.target.value) })
                  }
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900/70"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Warning Threshold (%)
                </span>
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={quotaDraft.warnPercent}
                  onChange={(e) =>
                    setQuotaDraft({ ...quotaDraft, warnPercent: Number(e.target.value) })
                  }
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900/70"
                />
              </label>

              <div className="flex flex-col justify-end">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Bell className="h-3.5 w-3.5 text-amber-500" />
                    24/7 Bot Alert
                  </span>
                  <input
                    type="checkbox"
                    checked={quotaDraft.alertEnabled}
                    onChange={(e) =>
                      setQuotaDraft({ ...quotaDraft, alertEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                </label>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-white/10">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Fires once per billing cycle via <code className="font-mono-tabular">dashboard-alert-monitor</code> (template <code className="font-mono-tabular">wan_fup_warning</code>).
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    syncQuotaEditorFromData(data.quota)
                    setShowQuotaEditor(false)
                  }}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-900/5 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuota}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingQuota ? 'Saving...' : 'Save Quota'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Daily (30d) / Monthly (12m) Stacked Bar Chart */}
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  chartMode === 'daily'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Daily (Last 30 Days)
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  chartMode === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Monthly (Last 12 Months)
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                Download (RX)
              </span>
              <span className="flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
                Upload (TX)
              </span>
            </div>
          </div>

          <StackedTrafficBarChart points={chartPoints} height={206} />
        </div>
      </section>

      {/* CARD B: Per-Client Bandwidth Usage (Daily / Weekly / Monthly) */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Per-Client Bandwidth Usage
                </h3>
                <span className="font-mono-tabular rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {periodClients.length} client{periodClients.length === 1 ? '' : 's'}
                </span>
                <span className="font-mono-tabular rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                  {clientAccounting.engine}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {clientPeriodLabel} · MAC-keyed totals with device aliases &amp; icons
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Switcher: Daily / Weekly / Monthly */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly (7d)' },
                  { id: 'monthly', label: 'Monthly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClientPeriod(tab.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    clientPeriod === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={filteredAndSortedClients.length === 0}
              onClick={handleExportClientsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-400/50 hover:text-emerald-600 disabled:opacity-45 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Qualcomm ECM / SFE Offload Hardware Limitation Notice */}
        {clientAccounting.offloadDetected && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="leading-relaxed">
              <strong className="font-semibold">
                Hardware Offload Notice ({clientAccounting.offloadType || 'ECM/SFE'}):
              </strong>{' '}
              {clientAccounting.offloadNote ||
                'Qualcomm ECM/SFE fast-path offload is active on OpenWrt 15.05.1 (Kernel 4.4.60). Per-client iptables counters may under-count hardware-offloaded flows compared to aggregate WAN totals; verify on RG-MA3063 hardware or pause fast-path via Client QoS for 100% per-client precision.'}
            </div>
          </div>
        )}

        {/* Per-Client Summary Ribbon */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="glass-inset rounded-2xl px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Client Traffic ({clientPeriod})
            </div>
            <div className="font-mono-tabular mt-1 text-base font-bold text-slate-900 dark:text-white">
              {formatBytes(periodGrandTotalBytes)}
            </div>
          </div>

          <div className="glass-inset rounded-2xl px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Top Consumer
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {topConsumer ? getClientDisplayName(topConsumer) : '—'}
              </span>
              {topConsumer && (
                <span className="font-mono-tabular shrink-0 text-xs font-bold text-sky-600 dark:text-sky-400">
                  {formatBytes(topConsumer.totalBytes, 1)} ({topConsumer.sharePercent.toFixed(1)}%)
                </span>
              )}
            </div>
          </div>

          <div className="glass-inset rounded-2xl px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tracked Devices
            </div>
            <div className="font-mono-tabular mt-1 flex items-baseline gap-2">
              <span className="text-base font-bold text-slate-900 dark:text-white">
                {periodClients.length}
              </span>
              <span className="text-[11px] text-slate-400">
                ({periodClients.filter((c) => c.active).length} online now)
              </span>
            </div>
          </div>
        </div>

        {/* Filter Pills + Search Input */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
            {(
              [
                { id: 'all', label: `All (${periodClients.length})` },
                { id: 'online', label: `Online (${periodClients.filter((c) => c.active).length})` },
                {
                  id: 'wifi',
                  label: `Wi-Fi (${periodClients.filter((c) => c.connectionType === 'wifi').length})`,
                },
                {
                  id: 'lan',
                  label: `LAN (${periodClients.filter((c) => c.connectionType === 'lan').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setClientFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  clientFilter === f.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localClientSearch}
              onChange={(e) => setLocalClientSearch(e.target.value)}
              placeholder="Filter client, IP, MAC..."
              className="w-full rounded-xl border border-slate-200/80 bg-white/80 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </div>
        </div>

        {/* Client Ranking Table */}
        {filteredAndSortedClients.length === 0 ? (
          <div className="glass-inset mt-4 flex flex-col items-center justify-center rounded-2xl px-6 py-10 text-center">
            <Users className="h-7 w-7 text-slate-400" />
            <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              {periodClients.length === 0
                ? `No per-client traffic recorded for ${clientPeriod} yet.`
                : 'No clients match the current filter.'}
            </p>
            <p className="mt-1 max-w-md text-[11px] text-slate-400">
              {periodClients.length === 0
                ? 'Per-client counters accumulate every 5 minutes via dashboard-traffic-collector.'
                : 'Try clearing the search query or switching filter pills.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 text-[10.5px] dark:border-white/10">
                  <th className="w-9 pb-2.5 font-semibold uppercase tracking-wider text-slate-400">
                    #
                  </th>
                  <th className="pb-2.5 font-semibold">
                    {renderClientSortBtn('Client', 'client')}
                  </th>
                  <th className="pb-2.5 font-semibold uppercase tracking-wider text-slate-400">
                    Link
                  </th>
                  <th className="pb-2.5 text-right font-semibold">
                    {renderClientSortBtn('Download (RX)', 'rx', true)}
                  </th>
                  <th className="pb-2.5 text-right font-semibold">
                    {renderClientSortBtn('Upload (TX)', 'tx', true)}
                  </th>
                  <th className="pb-2.5 text-right font-semibold">
                    {renderClientSortBtn('Total', 'total', true)}
                  </th>
                  <th className="w-36 pb-2.5 pl-4 font-semibold">
                    {renderClientSortBtn('Share', 'share')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
                {filteredAndSortedClients.map((client, idx) => {
                  const IconComp = resolveClientIcon(client)
                  const displayName = getClientDisplayName(client)
                  const rxRatio =
                    client.totalBytes > 0 ? (client.rxBytes / client.totalBytes) * 100 : 100
                  const barWidth = Math.max(2, Math.min(100, client.sharePercent))

                  return (
                    <tr
                      key={client.mac}
                      className="transition-colors hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.025]"
                    >
                      <td className="font-mono-tabular py-3 pr-2 font-semibold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.05] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                            <IconComp className="h-4 w-4" />
                            <span
                              className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                                client.active ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                              title={client.active ? 'Online' : 'Idle'}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-slate-900 dark:text-white">
                                {displayName}
                              </span>
                              {client.trusted === false && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300">
                                  Untrusted
                                </span>
                              )}
                            </div>
                            <div className="font-mono-tabular truncate text-[10.5px] text-slate-400">
                              {client.alias && client.hostname && client.alias !== client.hostname
                                ? `${client.hostname} · `
                                : ''}
                              {client.ip || 'No IP'} · {client.mac}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        {client.connectionType === 'wifi' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                            <Wifi className="h-3 w-3" />
                            {client.band ? `WiFi ${client.band}` : 'WiFi'}
                          </span>
                        ) : client.connectionType === 'lan' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <Cable className="h-3 w-3" />
                            {client.port ? `LAN P${client.port}` : 'LAN'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="font-mono-tabular py-3 pr-3 text-right font-medium text-sky-600 dark:text-sky-400">
                        {formatBytes(client.rxBytes)}
                      </td>
                      <td className="font-mono-tabular py-3 pr-3 text-right font-medium text-indigo-600 dark:text-indigo-400">
                        {formatBytes(client.txBytes)}
                      </td>
                      <td className="font-mono-tabular py-3 text-right font-bold text-slate-900 dark:text-white">
                        {formatBytes(client.totalBytes)}
                      </td>
                      <td className="py-3 pl-4">
                        <div className="flex items-center justify-between font-mono-tabular text-[10.5px]">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {client.sharePercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                          <div
                            className="flex h-full overflow-hidden rounded-full"
                            style={{ width: `${barWidth}%` }}
                          >
                            <div
                              className="h-full bg-sky-500"
                              style={{ width: `${rxRatio}%` }}
                              title={`Download: ${formatBytes(client.rxBytes)}`}
                            />
                            <div
                              className="h-full bg-indigo-500"
                              style={{ width: `${100 - rxRatio}%` }}
                              title={`Upload: ${formatBytes(client.txBytes)}`}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
