import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Bell,
  Cable,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  HardDrive,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import type {
  ClientDirectoryEntry,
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
  section?: 'all' | 'wan' | 'clients'
}

type WanChartMode = 'hourly' | 'daily' | 'monthly'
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

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays, 12, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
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

function buildClientEntriesFromTotals(
  totalsByMac: Map<string, [number, number]>,
  directory: Record<string, ClientDirectoryEntry>
): ClientTrafficEntry[] {
  let grandTotal = 0
  totalsByMac.forEach(([rx, tx]) => {
    grandTotal += rx + tx
  })

  const list: ClientTrafficEntry[] = []
  totalsByMac.forEach(([rx, tx], mac) => {
    const total = rx + tx
    if (total <= 0) return
    const meta = directory[mac]
    list.push({
      mac,
      hostname: meta?.hostname || mac,
      alias: meta?.alias,
      icon: meta?.icon,
      ip: meta?.ip || '',
      active: Boolean(meta?.active),
      trusted: meta?.trusted,
      connectionType: meta?.connectionType,
      band: meta?.band,
      port: meta?.port,
      rxBytes: rx,
      txBytes: tx,
      totalBytes: total,
      sharePercent: grandTotal > 0 ? Math.round((total / grandTotal) * 1000) / 10 : 0,
    })
  })
  return list.sort((a, b) => b.totalBytes - a.totalBytes)
}

export const TrafficHistoryCard: React.FC<TrafficHistoryCardProps> = ({
  settings,
  searchQuery = '',
  section = 'all',
}) => {
  const [data, setData] = useState<TrafficHistoryResponse>(() => generateFallbackTrafficHistory())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // WAN chart & period selector state
  const [chartMode, setChartMode] = useState<WanChartMode>('daily')
  const [wanHourlyDate, setWanHourlyDate] = useState<string>('')
  const [wanDailyStart, setWanDailyStart] = useState<string>('')
  const [wanDailyEnd, setWanDailyEnd] = useState<string>('')
  const [wanMonthlyYear, setWanMonthlyYear] = useState<string>('last12')

  // Quota modal state
  const [showQuotaModal, setShowQuotaModal] = useState(false)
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
  const [quotaModalError, setQuotaModalError] = useState<string | null>(null)
  const [quotaNotice, setQuotaNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [confirmResetScope, setConfirmResetScope] = useState<'all' | 'wan' | 'clients' | null>(null)
  const [resetting, setResetting] = useState(false)

  // Per-client period & filter state
  const [clientPeriod, setClientPeriod] = useState<ClientTrafficPeriod>('daily')
  const [clientHourlyDate, setClientHourlyDate] = useState<string>('')
  const [clientHourlyHour, setClientHourlyHour] = useState<string>('all')
  const [clientDailyStart, setClientDailyStart] = useState<string>('')
  const [clientDailyEnd, setClientDailyEnd] = useState<string>('')
  const [clientWeekOffset, setClientWeekOffset] = useState<number>(0) // 0=Last 7d, 1=Prev 7d, 2=2w ago, 3=3w ago
  const [clientMonthYear, setClientMonthYear] = useState<string>('')
  const [clientMonthKey, setClientMonthKey] = useState<string>('') // "YYYY-MM" or "all"
  const [clientFilter, setClientFilter] = useState<ClientFilterMode>('all')
  const [localClientSearch, setLocalClientSearch] = useState('')
  const [clientSort, setClientSort] = useState<ClientSortField>('total')
  const [clientSortDir, setClientSortDir] = useState<SortDirection>('desc')

  const todayDate = data.clientAccounting.dailyDate || new Date().toISOString().slice(0, 10)
  const currentMonth = data.clientAccounting.monthlyMonth || todayDate.slice(0, 7)

  const syncQuotaEditorFromData = useCallback((q: TrafficQuotaConfig) => {
    setQuotaDraft(q)
    const isExactTb = q.monthlyLimitGb >= 1024 && q.monthlyLimitGb % 1024 === 0
    setQuotaUnit(isExactTb ? 'TB' : 'GB')
    setQuotaInputVal(isExactTb ? String(q.monthlyLimitGb / 1024) : String(q.monthlyLimitGb))
  }, [])

  const openQuotaModal = (preEnable = false) => {
    setQuotaModalError(null)
    syncQuotaEditorFromData(preEnable ? { ...data.quota, enabled: true } : data.quota)
    setShowQuotaModal(true)
  }

  useEffect(() => {
    if (!showQuotaModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingQuota) setShowQuotaModal(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showQuotaModal, savingQuota])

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

  // Available period bounds derived from loaded data
  const availableWanHourlyDates = useMemo(() => {
    const keys = Object.keys(data.hourlyByDate ?? {}).sort()
    return keys.length > 0 ? keys : [todayDate]
  }, [data.hourlyByDate, todayDate])

  const availableWanDailyBounds = useMemo(() => {
    if (data.daily.length === 0) return { min: todayDate, max: todayDate }
    return { min: data.daily[0].date, max: data.daily[data.daily.length - 1].date }
  }, [data.daily, todayDate])

  const availableWanYears = useMemo(() => {
    const yrs = new Set<string>()
    for (const m of data.monthly) {
      if (m.month.length >= 4) yrs.add(m.month.slice(0, 4))
    }
    yrs.add(todayDate.slice(0, 4))
    return Array.from(yrs).sort((a, b) => b.localeCompare(a))
  }, [data.monthly, todayDate])

  const availableClientHourlyDates = useMemo(() => {
    const keys = Object.keys(data.clientsHourly ?? {}).sort()
    return keys.length > 0 ? keys : [todayDate]
  }, [data.clientsHourly, todayDate])

  const availableClientDailyDates = useMemo(() => {
    const keys = Object.keys(data.clientsByDate ?? {}).sort()
    return keys.length > 0 ? keys : [todayDate]
  }, [data.clientsByDate, todayDate])

  const availableClientYears = useMemo(() => {
    const yrs = new Set<string>()
    Object.keys(data.clientsByMonth ?? {}).forEach((m) => {
      if (m.length >= 4) yrs.add(m.slice(0, 4))
    })
    yrs.add(currentMonth.slice(0, 4))
    return Array.from(yrs).sort((a, b) => b.localeCompare(a))
  }, [data.clientsByMonth, currentMonth])

  // Initialize default period selections cleanly once data loads
  useEffect(() => {
    if (!wanHourlyDate || !availableWanHourlyDates.includes(wanHourlyDate)) {
      setWanHourlyDate(availableWanHourlyDates[availableWanHourlyDates.length - 1] || todayDate)
    }
  }, [wanHourlyDate, availableWanHourlyDates, todayDate])

  useEffect(() => {
    if (!wanDailyEnd) {
      const end = availableWanDailyBounds.max
      const defaultStart = shiftIsoDate(end, -29)
      setWanDailyEnd(end)
      setWanDailyStart(defaultStart < availableWanDailyBounds.min ? availableWanDailyBounds.min : defaultStart)
    }
  }, [wanDailyEnd, availableWanDailyBounds])

  useEffect(() => {
    if (!clientHourlyDate || !availableClientHourlyDates.includes(clientHourlyDate)) {
      setClientHourlyDate(availableClientHourlyDates[availableClientHourlyDates.length - 1] || todayDate)
    }
  }, [clientHourlyDate, availableClientHourlyDates, todayDate])

  useEffect(() => {
    if (!clientDailyStart || !clientDailyEnd) {
      setClientDailyStart(todayDate)
      setClientDailyEnd(todayDate)
    }
  }, [clientDailyStart, clientDailyEnd, todayDate])

  useEffect(() => {
    if (!clientMonthYear) {
      setClientMonthYear(currentMonth.slice(0, 4))
      setClientMonthKey(currentMonth)
    }
  }, [clientMonthYear, currentMonth])

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault()
    const numVal = Number(quotaInputVal)
    if (!Number.isFinite(numVal) || numVal <= 0) {
      setQuotaModalError('Enter a valid FUP quota limit greater than 0.')
      return
    }
    const monthlyLimitGb = Math.round((quotaUnit === 'TB' ? numVal * 1024 : numVal) * 10) / 10
    if (monthlyLimitGb < 1 || monthlyLimitGb > 1_000_000) {
      setQuotaModalError('Monthly FUP cap must be between 1 GB and 1,000 TB.')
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
    setQuotaModalError(null)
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
      setShowQuotaModal(false)
    } else {
      setQuotaModalError(res.error || 'Failed to save FUP quota.')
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

  // Filtered WAN chart series based on mode + selected period
  const activeWanSeries = useMemo(() => {
    if (chartMode === 'hourly') {
      const targetDate = wanHourlyDate || todayDate
      const pts = data.hourlyByDate?.[targetDate] ?? []
      const padded =
        pts.length === 24
          ? pts
          : Array.from({ length: 24 }, (_, h) => {
              const hk = String(h).padStart(2, '0')
              const found = pts.find((p) => p.hour === hk)
              return found ?? { hour: hk, rxBytes: 0, txBytes: 0 }
            })
      return {
        label: `Hourly · ${targetDate}`,
        points: padded.map<TrafficBarPoint>((p) => ({
          key: `${targetDate}-${p.hour}`,
          label: `${p.hour}:00`,
          fullLabel: `${targetDate} ${p.hour}:00–${p.hour}:59`,
          rxBytes: p.rxBytes,
          txBytes: p.txBytes,
        })),
      }
    }

    if (chartMode === 'daily') {
      const start = wanDailyStart || availableWanDailyBounds.min
      const end = wanDailyEnd || availableWanDailyBounds.max
      const lo = start <= end ? start : end
      const hi = start <= end ? end : start
      const filtered = data.daily.filter((d) => d.date >= lo && d.date <= hi)
      return {
        label: `${formatShortDateLabel(lo)} – ${formatShortDateLabel(hi)} (${filtered.length}d)`,
        points: filtered.map<TrafficBarPoint>((d) => ({
          key: d.date,
          label: formatShortDateLabel(d.date),
          fullLabel: d.date,
          rxBytes: d.rxBytes,
          txBytes: d.txBytes,
        })),
      }
    }

    // Monthly mode: either rolling Last 12 Months or full calendar year (Jan–Dec)
    if (wanMonthlyYear === 'last12') {
      const slice = data.monthly.slice(-12)
      return {
        label: 'Last 12 Months',
        points: slice.map<TrafficBarPoint>((m) => ({
          key: m.month,
          label: formatShortMonthLabel(m.month),
          fullLabel: formatFullMonthLabel(m.month),
          rxBytes: m.rxBytes,
          txBytes: m.txBytes,
        })),
      }
    }

    const byMonth = new Map(data.monthly.map((m) => [m.month, m]))
    const yearPts: TrafficBarPoint[] = Array.from({ length: 12 }, (_, idx) => {
      const mk = `${wanMonthlyYear}-${String(idx + 1).padStart(2, '0')}`
      const found = byMonth.get(mk)
      return {
        key: mk,
        label: MONTH_NAMES_SHORT[idx],
        fullLabel: formatFullMonthLabel(mk),
        rxBytes: found?.rxBytes ?? 0,
        txBytes: found?.txBytes ?? 0,
      }
    })
    return {
      label: `Year ${wanMonthlyYear} (Jan – Dec)`,
      points: yearPts,
    }
  }, [
    chartMode,
    wanHourlyDate,
    wanDailyStart,
    wanDailyEnd,
    wanMonthlyYear,
    data.hourlyByDate,
    data.daily,
    data.monthly,
    todayDate,
    availableWanDailyBounds,
  ])

  const activeWanPeriodTotal = useMemo(
    () => activeWanSeries.points.reduce((acc, p) => acc + p.rxBytes + p.txBytes, 0),
    [activeWanSeries.points]
  )

  const handleExportWanCsv = () => {
    const tag =
      chartMode === 'hourly'
        ? `hourly-${wanHourlyDate || todayDate}`
        : chartMode === 'daily'
          ? `daily-${wanDailyStart || todayDate}-to-${wanDailyEnd || todayDate}`
          : `monthly-${wanMonthlyYear}`
    downloadCsvFile(
      `ruijie-wan-${tag}.csv`,
      ['Period', 'Download (Bytes)', 'Upload (Bytes)', 'Total (Bytes)', 'Download (GB)', 'Upload (GB)', 'Total (GB)'],
      activeWanSeries.points.map((pt) => {
        const total = pt.rxBytes + pt.txBytes
        return [
          pt.fullLabel,
          pt.rxBytes,
          pt.txBytes,
          total,
          (pt.rxBytes / 1073741824).toFixed(3),
          (pt.txBytes / 1073741824).toFixed(3),
          (total / 1073741824).toFixed(3),
        ]
      })
    )
  }

  // Per-client dynamic aggregation for Hourly / Daily (range) / Weekly (week picker) / Monthly (year + month)
  const { periodClients, clientPeriodLabel, clientPeriodSlug } = useMemo(() => {
    const dir = data.clientDirectory ?? {}
    const hasGranularMaps = Object.keys(dir).length > 0

    if (clientPeriod === 'hourly') {
      const targetDate = clientHourlyDate || todayDate
      const dayHours = data.clientsHourly?.[targetDate] ?? {}
      const totals = new Map<string, [number, number]>()
      const addBucket = (bucket?: Record<string, [number, number]>) => {
        if (!bucket) return
        for (const [mac, [rx, tx]] of Object.entries(bucket)) {
          const prev = totals.get(mac) ?? [0, 0]
          totals.set(mac, [prev[0] + rx, prev[1] + tx])
        }
      }
      if (clientHourlyHour === 'all') {
        Object.values(dayHours).forEach((b) => addBucket(b))
      } else {
        addBucket(dayHours[clientHourlyHour])
      }
      const list = buildClientEntriesFromTotals(totals, dir)
      const label =
        clientHourlyHour === 'all'
          ? `Hourly · ${targetDate} (All 24h)`
          : `Hourly · ${targetDate} (${clientHourlyHour}:00–${clientHourlyHour}:59)`
      return {
        periodClients: list,
        clientPeriodLabel: label,
        clientPeriodSlug: `hourly-${targetDate}-${clientHourlyHour}`,
      }
    }

    if (clientPeriod === 'daily') {
      const start = clientDailyStart || todayDate
      const end = clientDailyEnd || todayDate
      const lo = start <= end ? start : end
      const hi = start <= end ? end : start
      if (!hasGranularMaps || !data.clientsByDate) {
        return {
          periodClients: data.clients.daily,
          clientPeriodLabel: `Today · ${todayDate}`,
          clientPeriodSlug: `daily-${todayDate}`,
        }
      }
      const totals = new Map<string, [number, number]>()
      for (const [ds, bucket] of Object.entries(data.clientsByDate)) {
        if (ds >= lo && ds <= hi) {
          for (const [mac, [rx, tx]] of Object.entries(bucket)) {
            const prev = totals.get(mac) ?? [0, 0]
            totals.set(mac, [prev[0] + rx, prev[1] + tx])
          }
        }
      }
      const label =
        lo === hi
          ? `Daily · ${lo}`
          : `Daily Range · ${formatShortDateLabel(lo)} – ${formatShortDateLabel(hi)}`
      return {
        periodClients: buildClientEntriesFromTotals(totals, dir),
        clientPeriodLabel: label,
        clientPeriodSlug: lo === hi ? `daily-${lo}` : `daily-${lo}-to-${hi}`,
      }
    }

    if (clientPeriod === 'weekly') {
      const endDate = shiftIsoDate(todayDate, -clientWeekOffset * 7)
      const startDate = shiftIsoDate(endDate, -6)
      if (!hasGranularMaps || !data.clientsByDate) {
        return {
          periodClients: data.clients.weekly,
          clientPeriodLabel: `Rolling Last 7 Days · ${formatShortDateLabel(startDate)} – ${formatShortDateLabel(endDate)}`,
          clientPeriodSlug: `weekly-${startDate}-to-${endDate}`,
        }
      }
      const totals = new Map<string, [number, number]>()
      for (const [ds, bucket] of Object.entries(data.clientsByDate)) {
        if (ds >= startDate && ds <= endDate) {
          for (const [mac, [rx, tx]] of Object.entries(bucket)) {
            const prev = totals.get(mac) ?? [0, 0]
            totals.set(mac, [prev[0] + rx, prev[1] + tx])
          }
        }
      }
      return {
        periodClients: buildClientEntriesFromTotals(totals, dir),
        clientPeriodLabel: `Weekly (7d) · ${formatShortDateLabel(startDate)} – ${formatShortDateLabel(endDate)}`,
        clientPeriodSlug: `weekly-${startDate}-to-${endDate}`,
      }
    }

    // Monthly mode: selected Year + Month (or Full Year)
    const yr = clientMonthYear || currentMonth.slice(0, 4)
    const mk = clientMonthKey || currentMonth
    if (!hasGranularMaps || !data.clientsByMonth) {
      return {
        periodClients: data.clients.monthly,
        clientPeriodLabel: `Monthly · ${formatFullMonthLabel(currentMonth)}`,
        clientPeriodSlug: `monthly-${currentMonth}`,
      }
    }
    const totals = new Map<string, [number, number]>()
    for (const [mKey, bucket] of Object.entries(data.clientsByMonth)) {
      const match = mk === 'all' ? mKey.startsWith(`${yr}-`) : mKey === mk
      if (match) {
        for (const [mac, [rx, tx]] of Object.entries(bucket)) {
          const prev = totals.get(mac) ?? [0, 0]
          totals.set(mac, [prev[0] + rx, prev[1] + tx])
        }
      }
    }
    const label =
      mk === 'all' ? `Full Year · ${yr}` : `Monthly · ${formatFullMonthLabel(mk)}`
    return {
      periodClients: buildClientEntriesFromTotals(totals, dir),
      clientPeriodLabel: label,
      clientPeriodSlug: mk === 'all' ? `yearly-${yr}` : `monthly-${mk}`,
    }
  }, [
    clientPeriod,
    clientHourlyDate,
    clientHourlyHour,
    clientDailyStart,
    clientDailyEnd,
    clientWeekOffset,
    clientMonthYear,
    clientMonthKey,
    data.clientDirectory,
    data.clientsHourly,
    data.clientsByDate,
    data.clientsByMonth,
    data.clients,
    todayDate,
    currentMonth,
  ])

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
    downloadCsvFile(
      `ruijie-clients-${clientPeriodSlug}.csv`,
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
        clientPeriodLabel,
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

  const applyWanDailyPreset = (days: number | 'all') => {
    const end = availableWanDailyBounds.max
    setWanDailyEnd(end)
    if (days === 'all') {
      setWanDailyStart(availableWanDailyBounds.min)
    } else {
      const start = shiftIsoDate(end, -(days - 1))
      setWanDailyStart(start < availableWanDailyBounds.min ? availableWanDailyBounds.min : start)
    }
  }

  const clientMinDate = availableClientDailyDates[0] || todayDate
  const clientMaxDate = availableClientDailyDates[availableClientDailyDates.length - 1] || todayDate
  const applyClientDailyPreset = (preset: 'today' | 'yesterday' | '7d' | '30d') => {
    if (preset === 'today') {
      setClientDailyStart(todayDate)
      setClientDailyEnd(todayDate)
    } else if (preset === 'yesterday') {
      const y = shiftIsoDate(todayDate, -1)
      const clamped = y < clientMinDate ? clientMinDate : y
      setClientDailyStart(clamped)
      setClientDailyEnd(clamped)
    } else {
      const span = preset === '7d' ? 6 : 29
      const s = shiftIsoDate(todayDate, -span)
      setClientDailyStart(s < clientMinDate ? clientMinDate : s)
      setClientDailyEnd(todayDate)
    }
  }

  return (
    <div className="space-y-4">
      {/* CARD A: WAN Bandwidth Usage History & ISP FUP Quota Tracker (#18) */}
      {section !== 'clients' && (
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
            {/* Visually distinct primary button for FUP Quota configuration */}
            <button
              type="button"
              onClick={() => openQuotaModal(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Configure FUP Quota
            </button>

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
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-slate-900/35 dark:bg-white/50"
                style={{ left: `${Math.min(99, Math.max(1, quota.warnPercent))}%` }}
                title={`Warning threshold: ${quota.warnPercent}%`}
              />
            </div>

            <div className="font-mono-tabular mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Remaining:{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {formatBytes(remainingBytes)}
                </strong>
              </span>
              <span>
                Resets day <strong>{quota.resetDay}</strong> · {daysRemaining} day
                {daysRemaining === 1 ? '' : 's'} remaining
              </span>
            </div>
          </div>
        ) : (
          <div className="glass-inset mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              ISP FUP quota tracking is currently disabled. Set a monthly cap (GB/TB) and billing
              reset day to monitor usage and receive 24/7 webhook warnings.
            </span>
            <button
              type="button"
              onClick={() => openQuotaModal(true)}
              className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
            >
              Enable FUP Tracker
            </button>
          </div>
        )}

        {/* Hourly / Daily / Monthly Chart Controls + Period Pickers */}
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Granularity Tabs */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'hourly', label: 'Hourly (24h)' },
                  { id: 'daily', label: 'Daily' },
                  { id: 'monthly', label: 'Monthly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartMode(tab.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    chartMode === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Period Filter Controls per Tab */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {chartMode === 'hourly' && (
                <>
                  <div className="flex items-center gap-1">
                    {availableWanHourlyDates.slice(-2).reverse().map((ds) => (
                      <button
                        key={ds}
                        type="button"
                        onClick={() => setWanHourlyDate(ds)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                          wanHourlyDate === ds
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900 dark:bg-white/[0.07] dark:text-slate-300'
                        }`}
                      >
                        {ds === todayDate ? 'Today' : ds === shiftIsoDate(todayDate, -1) ? 'Yesterday' : formatShortDateLabel(ds)}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1 text-[11px] dark:border-white/10 dark:bg-white/[0.06]">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="date"
                      value={wanHourlyDate}
                      min={availableWanHourlyDates[0]}
                      max={availableWanHourlyDates[availableWanHourlyDates.length - 1]}
                      onChange={(e) => e.target.value && setWanHourlyDate(e.target.value)}
                      className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                    />
                  </label>
                </>
              )}

              {chartMode === 'daily' && (
                <>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { label: '7d', val: 7 as const },
                        { label: '14d', val: 14 as const },
                        { label: '30d', val: 30 as const },
                        { label: 'All', val: 'all' as const },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyWanDailyPreset(p.val)}
                        className="rounded-lg bg-slate-900/[0.05] px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-sky-500/15 hover:text-sky-700 dark:bg-white/[0.07] dark:text-slate-300 dark:hover:text-sky-300"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1 text-[11px] dark:border-white/10 dark:bg-white/[0.06]">
                    <input
                      type="date"
                      aria-label="WAN daily start date"
                      value={wanDailyStart}
                      min={availableWanDailyBounds.min}
                      max={wanDailyEnd || availableWanDailyBounds.max}
                      onChange={(e) => e.target.value && setWanDailyStart(e.target.value)}
                      className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                    />
                    <span className="text-slate-400">→</span>
                    <input
                      type="date"
                      aria-label="WAN daily end date"
                      value={wanDailyEnd}
                      min={wanDailyStart || availableWanDailyBounds.min}
                      max={availableWanDailyBounds.max}
                      onChange={(e) => e.target.value && setWanDailyEnd(e.target.value)}
                      className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                    />
                  </div>
                </>
              )}

              {chartMode === 'monthly' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400">Year:</span>
                  <select
                    aria-label="Select WAN monthly year"
                    value={wanMonthlyYear}
                    onChange={(e) => setWanMonthlyYear(e.target.value)}
                    className="font-mono-tabular rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="last12">Last 12 Months</option>
                    {availableWanYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr} (Jan – Dec)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              Showing <strong className="text-slate-700 dark:text-slate-200">{activeWanSeries.label}</strong>
              {' · '}Period Total{' '}
              <strong className="text-slate-800 dark:text-slate-100">
                {formatBytes(activeWanPeriodTotal)}
              </strong>
            </span>
            <div className="flex items-center gap-4">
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

          <StackedTrafficBarChart points={activeWanSeries.points} height={206} />
        </div>
      </section>
      )}

      {/* CARD B: Client Bandwidth Usage (Hourly / Daily / Weekly / Monthly + Period Pickers) */}
      {section !== 'wan' && (
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Client Bandwidth Usage
                </h3>
                <span className="font-mono-tabular rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {periodClients.length} client{periodClients.length === 1 ? '' : 's'}
                </span>
                <span className="font-mono-tabular rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                  {clientAccounting.engine}
                </span>
                {section === 'clients' && data.source === 'fallback' && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    Demo Preview
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {clientPeriodLabel} · MAC-keyed totals with device aliases &amp; icons
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Switcher: Hourly / Daily / Weekly / Monthly */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'hourly', label: 'Hourly' },
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClientPeriod(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    clientPeriod === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {section === 'clients' && (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void loadHistory(false)}
                title="Refresh client bandwidth usage"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-sky-400/50 hover:text-sky-600 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}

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

        {/* Per-Client Period Picker Bar (matches Hourly / Daily Range / Weekly / Monthly Year+Month) */}
        <div className="glass-inset mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <Clock className="h-3.5 w-3.5 text-indigo-500" />
            Period Filter:
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {clientPeriod === 'hourly' && (
              <>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] dark:border-white/10 dark:bg-white/[0.06]">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="date"
                    aria-label="Client hourly date"
                    value={clientHourlyDate}
                    min={availableClientHourlyDates[0]}
                    max={availableClientHourlyDates[availableClientHourlyDates.length - 1]}
                    onChange={(e) => e.target.value && setClientHourlyDate(e.target.value)}
                    className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                  />
                </label>
                <select
                  aria-label="Client hour slot"
                  value={clientHourlyHour}
                  onChange={(e) => setClientHourlyHour(e.target.value)}
                  className="font-mono-tabular rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">All Hours (00:00–23:59)</option>
                  {Array.from({ length: 24 }, (_, h) => {
                    const hk = String(h).padStart(2, '0')
                    return (
                      <option key={hk} value={hk}>
                        {hk}:00 – {hk}:59
                      </option>
                    )
                  })}
                </select>
              </>
            )}

            {clientPeriod === 'daily' && (
              <>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: '7d', label: '7d' },
                      { id: '30d', label: '30d' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyClientDailyPreset(p.id)}
                      className="rounded-lg bg-slate-900/[0.05] px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-indigo-500/15 hover:text-indigo-700 dark:bg-white/[0.07] dark:text-slate-300 dark:hover:text-indigo-300"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] dark:border-white/10 dark:bg-white/[0.06]">
                  <input
                    type="date"
                    aria-label="Client daily start date"
                    value={clientDailyStart}
                    min={clientMinDate}
                    max={clientDailyEnd || clientMaxDate}
                    onChange={(e) => e.target.value && setClientDailyStart(e.target.value)}
                    className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                  />
                  <span className="text-slate-400">→</span>
                  <input
                    type="date"
                    aria-label="Client daily end date"
                    value={clientDailyEnd}
                    min={clientDailyStart || clientMinDate}
                    max={clientMaxDate}
                    onChange={(e) => e.target.value && setClientDailyEnd(e.target.value)}
                    className="font-mono-tabular bg-transparent text-[11px] font-semibold text-slate-700 outline-none dark:text-slate-200"
                  />
                </div>
              </>
            )}

            {clientPeriod === 'weekly' && (
              <div className="flex flex-wrap items-center gap-1">
                {[0, 1, 2, 3].map((offset) => {
                  const endD = shiftIsoDate(todayDate, -offset * 7)
                  const startD = shiftIsoDate(endD, -6)
                  const title =
                    offset === 0
                      ? 'Last 7d'
                      : offset === 1
                        ? 'Prev 7d'
                        : `${offset}w ago`
                  return (
                    <button
                      key={offset}
                      type="button"
                      onClick={() => setClientWeekOffset(offset)}
                      title={`${startD} to ${endD}`}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        clientWeekOffset === offset
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900 dark:bg-white/[0.07] dark:text-slate-300'
                      }`}
                    >
                      {title} ({formatShortDateLabel(startD)}–{formatShortDateLabel(endD)})
                    </button>
                  )
                })}
              </div>
            )}

            {clientPeriod === 'monthly' && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Client monthly year"
                  value={clientMonthYear}
                  onChange={(e) => {
                    const nextYear = e.target.value
                    setClientMonthYear(nextYear)
                    if (clientMonthKey !== 'all') {
                      const mm = clientMonthKey.slice(5, 7) || currentMonth.slice(5, 7)
                      setClientMonthKey(`${nextYear}-${mm}`)
                    }
                  }}
                  className="font-mono-tabular rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                >
                  {availableClientYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Client month"
                  value={clientMonthKey}
                  onChange={(e) => setClientMonthKey(e.target.value)}
                  className="font-mono-tabular rounded-xl border border-slate-200/80 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">Full Year {clientMonthYear}</option>
                  {MONTH_NAMES_SHORT.map((name, idx) => {
                    const mk = `${clientMonthYear}-${String(idx + 1).padStart(2, '0')}`
                    return (
                      <option key={mk} value={mk}>
                        {name} {clientMonthYear}
                      </option>
                    )
                  })}
                </select>
              </div>
            )}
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
              Total Client Traffic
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
                ? `No per-client traffic recorded for ${clientPeriodLabel}.`
                : 'No clients match the current filter.'}
            </p>
            <p className="mt-1 max-w-md text-[11px] text-slate-400">
              {periodClients.length === 0
                ? 'Try selecting another date/hour/month or wait for 5-minute collector samples.'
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
      )}

      {/* Configure ISP FUP Quota Modal (consistent with all other dashboard modals, portaled to body) */}
      {section !== 'clients' && showQuotaModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
            onClick={() => !savingQuota && setShowQuotaModal(false)}
          >
            <form
              onSubmit={handleSaveQuota}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel-strong w-full max-w-md rounded-3xl bg-white/[0.97] p-5 shadow-2xl dark:bg-slate-900/[0.97] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                    <SlidersHorizontal className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Configure ISP FUP Quota
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Monthly cap, billing reset day &amp; 24/7 webhook alert
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingQuota}
                  onClick={() => setShowQuotaModal(false)}
                  className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3.5 text-xs">
                <label className="glass-inset flex cursor-pointer items-center justify-between rounded-2xl px-3.5 py-2.5">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      Enable Monthly FUP Cap
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      Track quota progress &amp; projected end-of-cycle usage
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={quotaDraft.enabled}
                    onChange={(e) => setQuotaDraft({ ...quotaDraft, enabled: e.target.checked })}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Monthly FUP Limit
                  </span>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={quotaInputVal}
                      onChange={(e) => setQuotaInputVal(e.target.value)}
                      className="font-mono-tabular w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                    />
                    <select
                      value={quotaUnit}
                      onChange={(e) => setQuotaUnit(e.target.value as 'GB' | 'TB')}
                      className="font-mono-tabular rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs font-semibold outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-slate-900"
                    >
                      <option value="GB">GB</option>
                      <option value="TB">TB</option>
                    </select>
                  </div>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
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
                      className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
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
                      className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                    />
                  </label>
                </div>

                <label className="glass-inset flex cursor-pointer items-center justify-between rounded-2xl px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-amber-500" />
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        24/7 Bot Alert on Threshold
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Once per billing cycle via{' '}
                        <code className="font-mono-tabular">wan_fup_warning</code>
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={quotaDraft.alertEnabled}
                    onChange={(e) =>
                      setQuotaDraft({ ...quotaDraft, alertEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                </label>

                {quotaModalError && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{quotaModalError}</span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingQuota}
                  onClick={() => setShowQuotaModal(false)}
                  className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuota}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingQuota ? 'Saving...' : 'Save Quota'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  )
}
