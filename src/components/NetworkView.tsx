import React, { useState } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  Cable,
  Clock,
  Gauge,
  Globe,
  Laptop,
  Network,
  Radio,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Tv,
  Wifi,
  X,
} from 'lucide-react'
import type {
  ClientBlockMode,
  DashboardSnapshot,
  DhcpClient,
  TelemetryPoint,
} from '../types/dashboard'
import { formatMbps, formatShortUptime } from '../utils/format'
import { DualThroughputChart, Sparkline } from './Charts'

interface NetworkViewProps {
  snapshot: DashboardSnapshot
  history: TelemetryPoint[]
  searchQuery: string
  onTrustDevice?: (client: DhcpClient) => Promise<void>
  onUntrustDevice?: (mac: string) => Promise<void>
  onTrustAllDevices?: () => Promise<void>
  onSetClientLimit?: (payload: {
    client: DhcpClient
    limitDownKbps: number
    limitUpKbps: number
  }) => Promise<{ ok: boolean; error?: string }>
  onSetClientBlock?: (payload: {
    client: DhcpClient
    blocked: boolean
    blockMode?: ClientBlockMode
  }) => Promise<{ ok: boolean; error?: string }>
}

function clientIcon(hostname: string) {
  const lower = hostname.toLowerCase()
  if (lower.includes('arm') || lower.includes('server') || lower.includes('node')) return Server
  if (lower.includes('iphone') || lower.includes('android') || lower.includes('pixel')) return Smartphone
  if (lower.includes('tv')) return Tv
  return Laptop
}

type ClientFilter = 'all' | 'online' | 'untrusted' | 'blocked' | '5G' | '2.4G' | 'lan'

const RATE_PRESETS_MBPS = [
  { label: '2 Mbps', down: 2, up: 1 },
  { label: '5 Mbps', down: 5, up: 2 },
  { label: '10 Mbps', down: 10, up: 5 },
  { label: '25 Mbps', down: 25, up: 10 },
  { label: '50 Mbps', down: 50, up: 25 },
  { label: 'Unlimited', down: 0, up: 0 },
] as const

function formatKbpsRate(kbps?: number): string {
  if (!kbps || kbps <= 0) return '∞'
  if (kbps >= 1000) {
    const mbps = kbps / 1000
    return `${Number.isInteger(mbps) ? mbps : mbps.toFixed(1)} Mbps`
  }
  return `${kbps} Kbps`
}

function rssiTone(rssi?: number): string {
  if (rssi === undefined) return 'text-slate-400'
  if (rssi >= -60) return 'text-emerald-600 dark:text-emerald-400'
  if (rssi >= -72) return 'text-amber-600 dark:text-amber-400'
  return 'text-rose-600 dark:text-rose-400'
}

export const NetworkView: React.FC<NetworkViewProps> = ({
  snapshot,
  history,
  searchQuery,
  onTrustDevice,
  onUntrustDevice,
  onTrustAllDevices,
  onSetClientLimit,
  onSetClientBlock,
}) => {
  const [clientFilter, setClientFilter] = useState<ClientFilter>('all')
  const [trustingAll, setTrustingAll] = useState(false)
  const [limitTarget, setLimitTarget] = useState<DhcpClient | null>(null)
  const [downMbpsInput, setDownMbpsInput] = useState<string>('')
  const [upMbpsInput, setUpMbpsInput] = useState<string>('')
  const [blockTarget, setBlockTarget] = useState<DhcpClient | null>(null)
  const [blockMode, setBlockMode] = useState<ClientBlockMode>('wan')
  const [policyBusy, setPolicyBusy] = useState(false)
  const [policyError, setPolicyError] = useState<string | null>(null)
  const { interfaces, clients } = snapshot

  const filteredInterfaces = interfaces.filter((iface) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      iface.name.toLowerCase().includes(q) ||
      iface.device.toLowerCase().includes(q) ||
      iface.ipv4.toLowerCase().includes(q) ||
      iface.protocol.toLowerCase().includes(q)
    )
  })

  const filteredClients = clients.filter((c) => {
    if (clientFilter === 'online' && !c.active) return false
    if (clientFilter === 'untrusted' && c.trusted !== false) return false
    if (clientFilter === 'blocked' && c.blocked !== true) return false
    if (clientFilter === '5G' && c.band !== '5G') return false
    if (clientFilter === '2.4G' && c.band !== '2.4G') return false
    if (clientFilter === 'lan' && c.connectionType !== 'lan') return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      c.hostname.toLowerCase().includes(q) ||
      c.ip.includes(q) ||
      c.mac.toLowerCase().includes(q) ||
      (c.ssid ?? '').toLowerCase().includes(q) ||
      (c.band ?? '').toLowerCase().includes(q)
    )
  })

  const activeCount = clients.filter((c) => c.active).length
  const untrustedCount = clients.filter((c) => c.trusted === false).length
  const blockedCount = clients.filter((c) => c.blocked === true).length
  const wanIface = interfaces.find((i) => i.id === 'wan')

  const openLimitModal = (client: DhcpClient) => {
    setPolicyError(null)
    setLimitTarget(client)
    setDownMbpsInput(client.limitDownKbps ? String(client.limitDownKbps / 1000) : '')
    setUpMbpsInput(client.limitUpKbps ? String(client.limitUpKbps / 1000) : '')
  }

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!limitTarget || !onSetClientLimit) return
    const downNum = downMbpsInput.trim() === '' ? 0 : Number(downMbpsInput)
    const upNum = upMbpsInput.trim() === '' ? 0 : Number(upMbpsInput)
    if (Number.isNaN(downNum) || Number.isNaN(upNum) || downNum < 0 || upNum < 0) {
      setPolicyError('Enter valid non-negative speeds in Mbps (leave blank or 0 for Unlimited).')
      return
    }
    setPolicyBusy(true)
    setPolicyError(null)
    const res = await onSetClientLimit({
      client: limitTarget,
      limitDownKbps: Math.round(downNum * 1000),
      limitUpKbps: Math.round(upNum * 1000),
    })
    setPolicyBusy(false)
    if (res.ok) {
      setLimitTarget(null)
    } else {
      setPolicyError(res.error || 'Failed to apply bandwidth limit.')
    }
  }

  const handleConfirmBlock = async () => {
    if (!blockTarget || !onSetClientBlock) return
    setPolicyBusy(true)
    setPolicyError(null)
    const res = await onSetClientBlock({
      client: blockTarget,
      blocked: true,
      blockMode,
    })
    setPolicyBusy(false)
    if (res.ok) {
      setBlockTarget(null)
    } else {
      setPolicyError(res.error || 'Failed to block client.')
    }
  }

  const handleUnblock = async (client: DhcpClient) => {
    if (!onSetClientBlock) return
    setPolicyBusy(true)
    await onSetClientBlock({ client, blocked: false })
    setPolicyBusy(false)
  }

  return (
    <div className="space-y-5">
      {/* Live Aggregate WAN Chart */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Real-Time WAN Traffic
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Router Up <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">{formatShortUptime(snapshot.system.uptimeSeconds)}</span>
              {wanIface && (
                <>
                  {' '}· WAN Up{' '}
                  <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                    {formatShortUptime(wanIface.uptimeSeconds)}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Download (Rx)
            </span>
            <span className="flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
              Upload (Tx)
            </span>
          </div>
        </div>
        <DualThroughputChart
          rxValues={history.map((h) => h.rxMbps)}
          txValues={history.map((h) => h.txMbps)}
          height={150}
        />
      </section>

      {/* ISP Health Monitor (Multi-Target Latency, Jitter, Loss & WAN Events) */}
      {snapshot.ispHealth && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    ISP Health Monitor
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize ${
                      snapshot.ispHealth.overallStatus === 'healthy'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : snapshot.ispHealth.overallStatus === 'degraded'
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {snapshot.ispHealth.overallStatus}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {snapshot.isp.provider} · 24/7 cron &amp; live multi-target probe · Checked{' '}
                  <span className="font-mono-tabular">{snapshot.ispHealth.checkedAt}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs">
              <span className="rounded-xl bg-slate-900/[0.04] px-2.5 py-1 text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
                Avg <strong>{snapshot.ispHealth.avgLatencyMs} ms</strong>
              </span>
              <span className="rounded-xl bg-slate-900/[0.04] px-2.5 py-1 text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
                Jitter <strong>{snapshot.ispHealth.avgJitterMs} ms</strong>
              </span>
              <span
                className={`rounded-xl px-2.5 py-1 font-semibold ${
                  snapshot.ispHealth.packetLossPercent === 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                Loss {snapshot.ispHealth.packetLossPercent}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(snapshot.ispHealth.targets ?? []).map((t) => (
              <div key={t.id} className="glass-inset rounded-2xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.label}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-400">{t.host}</div>
                  </div>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      t.status === 'healthy'
                        ? 'bg-emerald-500'
                        : t.status === 'degraded'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200/70 border-t border-slate-200/70 pt-2 text-center font-mono-tabular dark:divide-white/10 dark:border-white/10">
                  <div>
                    <div className="text-[10px] text-slate-400">Avg</div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.status === 'down' ? '—' : `${t.avgMs}ms`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Jitter</div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {t.status === 'down' ? '—' : `${t.jitterMs}ms`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Loss</div>
                    <div
                      className={`text-xs font-semibold ${
                        t.lossPercent === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {t.lossPercent}%
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Latency Trend */}
            <div className="glass-inset rounded-2xl p-3.5 lg:col-span-6">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Activity className="h-3.5 w-3.5 text-sky-500" />
                  ISP Latency Trend
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {(snapshot.ispHealth.history ?? []).length} samples
                </span>
              </div>
              <Sparkline
                values={(snapshot.ispHealth.history ?? []).map((p) => p.avgMs)}
                color={snapshot.ispHealth.overallStatus === 'healthy' ? '#0ea5e9' : '#f59e0b'}
                height={52}
              />
            </div>

            {/* WAN Outage / Reconnect Log */}
            <div className="glass-inset rounded-2xl p-3.5 lg:col-span-6">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  WAN Link Event History
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {(snapshot.ispHealth.wanEvents ?? []).length} events
                </span>
              </div>
              <div className="max-h-[82px] space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                {(snapshot.ispHealth.wanEvents ?? []).length === 0 ? (
                  <p className="text-slate-400">No WAN interruptions recorded.</p>
                ) : (
                  (snapshot.ispHealth.wanEvents ?? []).slice(0, 6).map((ev, idx) => (
                    <div key={`${ev.time}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            ev.event === 'up'
                              ? 'bg-emerald-500'
                              : ev.event === 'down'
                              ? 'bg-rose-500'
                              : 'bg-sky-500'
                          }`}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-200">{ev.detail}</span>
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[10px] text-slate-400">
                        {ev.time}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Interfaces Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredInterfaces.map((iface) => (
          <div key={iface.id} className="glass-panel glass-panel-hover rounded-3xl p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  {iface.id === 'wwan' ? (
                    <Radio className="h-5 w-5" />
                  ) : iface.id === 'lan' ? (
                    <Wifi className="h-5 w-5" />
                  ) : (
                    <Network className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {iface.name}
                    </h4>
                    <span className="font-mono-tabular rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-white/10 dark:text-slate-300">
                      {iface.device}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{iface.protocol}</p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  iface.status === 'up'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    iface.status === 'up' ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                {iface.status.toUpperCase()}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400">IPv4 Address</div>
                <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                  {iface.ipv4}
                </div>
                {iface.gateway && (
                  <div className="font-mono-tabular mt-0.5 text-[10.5px] text-slate-400">
                    GW {iface.gateway}
                  </div>
                )}
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400">Live Rate</div>
                <div className="mt-0.5 flex items-center gap-3 font-mono-tabular font-semibold">
                  <span className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                    <ArrowDown className="h-3 w-3" />
                    {formatMbps(iface.rxMbps)}
                  </span>
                  <span className="flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400">
                    <ArrowUp className="h-3 w-3" />
                    {formatMbps(iface.txMbps)}
                  </span>
                </div>
                <div className="font-mono-tabular mt-0.5 text-[10.5px] text-slate-400">
                  Up {formatShortUptime(iface.uptimeSeconds)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Total Rx: <strong className="font-mono-tabular">{iface.rxTotalGb} GB</strong> · Tx:{' '}
                <strong className="font-mono-tabular">{iface.txTotalGb} GB</strong>
              </span>
              {iface.mac && <span className="font-mono-tabular text-slate-400">{iface.mac}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* DHCP Leases & Active Clients Table */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Connected Clients &amp; WiFi / LAN Topology
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeCount} active / {clients.length} total devices on{' '}
              <span className="font-mono-tabular">
                {snapshot.interfaces.find((i) => i.id === 'lan')?.ipv4 || snapshot.system.routerIp}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {untrustedCount > 0 && onTrustAllDevices && (
              <button
                type="button"
                disabled={trustingAll}
                onClick={async () => {
                  setTrustingAll(true)
                  await onTrustAllDevices()
                  setTrustingAll(false)
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {trustingAll ? 'Trusting...' : `Trust All (${untrustedCount})`}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'online', label: 'Online' },
                  { id: 'untrusted', label: untrustedCount > 0 ? `Untrusted (${untrustedCount})` : 'Untrusted' },
                  { id: 'blocked', label: blockedCount > 0 ? `Blocked (${blockedCount})` : 'Blocked' },
                  { id: '5G', label: 'WiFi 5G' },
                  { id: '2.4G', label: 'WiFi 2.4G' },
                  { id: 'lan', label: 'Wired LAN' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClientFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    clientFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] uppercase tracking-wider text-slate-400 dark:border-white/10">
                <th className="pb-3 font-semibold">Device</th>
                <th className="pb-3 font-semibold">IPv4 / MAC</th>
                <th className="pb-3 font-semibold">Connection</th>
                <th className="pb-3 font-semibold">Signal / Link</th>
                <th className="pb-3 font-semibold">Uptime</th>
                <th className="pb-3 font-semibold">Lease</th>
                <th className="pb-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {filteredClients.map((client) => {
                const Icon = clientIcon(client.hostname)
                const isWifi = client.connectionType === 'wifi'
                const hasLimit = Boolean(
                  (client.limitDownKbps && client.limitDownKbps > 0) ||
                    (client.limitUpKbps && client.limitUpKbps > 0)
                )
                return (
                  <tr
                    key={`${client.ip}-${client.mac}`}
                    className={`transition-colors ${
                      client.blocked
                        ? 'bg-rose-500/[0.04] hover:bg-rose-500/[0.07] dark:bg-rose-500/[0.06]'
                        : 'hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                          <Icon className="h-4 w-4" />
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                              client.blocked
                                ? 'bg-rose-500'
                                : client.active
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="max-w-[160px] truncate font-semibold text-slate-800 dark:text-slate-100">
                              {client.hostname}
                            </span>
                            {client.isCurrentAdmin && (
                              <span className="shrink-0 rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                This Device
                              </span>
                            )}
                            {client.blocked && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                <Ban className="h-2.5 w-2.5" />
                                Blocked ({client.blockMode === 'full' ? 'Full' : 'WAN'})
                              </span>
                            )}
                            {client.trusted === false && !client.blocked && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="h-2.5 w-2.5" />
                                New
                              </span>
                            )}
                          </div>
                          {hasLimit && !client.blocked && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <Gauge className="h-2.5 w-2.5" />
                              ↓ {formatKbpsRate(client.limitDownKbps)} · ↑{' '}
                              {formatKbpsRate(client.limitUpKbps)}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      <div className="font-medium text-sky-700 dark:text-sky-300">{client.ip}</div>
                      <div className="text-[10.5px] text-slate-400">{client.mac}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {isWifi ? (
                        <div className="flex flex-col">
                          <span className="inline-flex w-fit items-center gap-1 rounded-lg bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                            <Wifi className="h-3 w-3" />
                            WiFi {client.band || ''}
                          </span>
                          {client.ssid && (
                            <span className="mt-0.5 text-[10.5px] text-slate-400">{client.ssid}</span>
                          )}
                        </div>
                      ) : client.connectionType === 'lan' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                          <Cable className="h-3 w-3" />
                          LAN{client.port ? ` Port ${client.port}` : ''}
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-slate-500">{client.interface}</span>
                      )}
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      {isWifi && client.rssi !== undefined ? (
                        <div>
                          <span className={`font-semibold ${rssiTone(client.rssi)}`}>
                            {client.rssi} dBm
                          </span>
                          {client.linkSpeedMbps ? (
                            <div className="text-[10.5px] text-slate-400">
                              {client.linkSpeedMbps} Mbps
                            </div>
                          ) : null}
                        </div>
                      ) : client.linkSpeedMbps ? (
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {client.linkSpeedMbps} Mbps
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      {client.active && client.uptimeSeconds !== undefined && client.uptimeSeconds > 0 ? (
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {formatShortUptime(client.uptimeSeconds)}
                        </span>
                      ) : !client.active && client.inactiveSeconds !== undefined && client.inactiveSeconds > 0 ? (
                        <span className="text-[11px] text-slate-400">
                          Idle {formatShortUptime(client.inactiveSeconds)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                          client.leaseExpires === 'Static Lease'
                            ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {client.leaseExpires}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onSetClientLimit && (
                          <button
                            type="button"
                            onClick={() => openLimitModal(client)}
                            title="Set per-client download/upload bandwidth limit"
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                              hasLimit
                                ? 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300'
                                : 'border-slate-200/90 bg-white/80 text-slate-600 hover:border-indigo-400/50 hover:text-indigo-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300'
                            }`}
                          >
                            <Gauge className="h-3 w-3" />
                            Limit
                          </button>
                        )}
                        {onSetClientBlock && (
                          client.blocked ? (
                            <button
                              type="button"
                              disabled={policyBusy}
                              onClick={() => void handleUnblock(client)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              Unblock
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(client.isCurrentAdmin)}
                              title={
                                client.isCurrentAdmin
                                  ? 'Self-lockout protection: cannot block your current admin device'
                                  : 'Block client internet or network access'
                              }
                              onClick={() => {
                                setPolicyError(null)
                                setBlockMode('wan')
                                setBlockTarget(client)
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2 py-1 text-[10.5px] font-semibold text-rose-600 hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-400"
                            >
                              <Ban className="h-3 w-3" />
                              Block
                            </button>
                          )
                        )}
                        {client.trusted === false && onTrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onTrustDevice(client)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Trust
                          </button>
                        ) : client.trusted === true && onUntrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onUntrustDevice(client.mac)}
                            title="Trusted device (click to mark untrusted)"
                            className="rounded-lg p-1 text-emerald-600 hover:bg-slate-900/5 dark:text-emerald-400 dark:hover:bg-white/10"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            client.blocked
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : client.active
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-200/70 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                          }`}
                        >
                          {client.blocked ? 'Blocked' : client.active ? 'Online' : 'Idle'}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {snapshot.clientControlStatus &&
          (snapshot.clientControlStatus.blockedCount > 0 ||
            snapshot.clientControlStatus.limitedCount > 0) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
              <span>
                Active policies:{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {snapshot.clientControlStatus.blockedCount} blocked
                </strong>
                {' · '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {snapshot.clientControlStatus.limitedCount} rate-limited
                </strong>
              </span>
              <span className="font-mono-tabular text-[10.5px] text-slate-400">
                Shaper: {snapshot.clientControlStatus.shaperEngine}
                {snapshot.clientControlStatus.appliedAt
                  ? ` · Synced ${snapshot.clientControlStatus.appliedAt}`
                  : ''}
              </span>
            </div>
          )}
      </section>

      {/* Per-Client Bandwidth Limit Modal */}
      {limitTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !policyBusy && setLimitTarget(null)}
        >
          <form
            onSubmit={handleSaveLimit}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  <Gauge className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Bandwidth Limit
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {limitTarget.hostname} ·{' '}
                    <span className="font-mono-tabular">{limitTarget.mac}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={policyBusy}
                onClick={() => setLimitTarget(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Quick Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RATE_PRESETS_MBPS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setDownMbpsInput(p.down > 0 ? String(p.down) : '')
                      setUpMbpsInput(p.up > 0 ? String(p.up) : '')
                    }}
                    className="rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-400 hover:text-indigo-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Download (Mbps)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step="0.5"
                  placeholder="Unlimited"
                  value={downMbpsInput}
                  onChange={(e) => setDownMbpsInput(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Upload (Mbps)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step="0.5"
                  placeholder="Unlimited"
                  value={upMbpsInput}
                  onChange={(e) => setUpMbpsInput(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>
            </div>

            <p className="mt-2.5 text-[11px] text-slate-400">
              Policies are bound by MAC address and persist across DHCP renewals, firewall restarts, and router reboots.
            </p>

            {policyError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{policyError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={policyBusy}
                onClick={async () => {
                  if (!onSetClientLimit) return
                  setPolicyBusy(true)
                  const res = await onSetClientLimit({
                    client: limitTarget,
                    limitDownKbps: 0,
                    limitUpKbps: 0,
                  })
                  setPolicyBusy(false)
                  if (res.ok) setLimitTarget(null)
                  else setPolicyError(res.error || 'Failed to clear limit.')
                }}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10"
              >
                Clear Limit
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={policyBusy}
                  onClick={() => setLimitTarget(null)}
                  className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={policyBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  {policyBusy ? 'Applying...' : 'Apply Limit'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Block Client Modal */}
      {blockTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !policyBusy && setBlockTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <ShieldOff className="h-4.5 w-4.5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Block Client Access?
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Restrict{' '}
                  <strong className="text-slate-800 dark:text-slate-100">
                    {blockTarget.hostname}
                  </strong>{' '}
                  (<span className="font-mono-tabular">{blockTarget.ip}</span> ·{' '}
                  <span className="font-mono-tabular">{blockTarget.mac}</span>). Active connections
                  will be terminated immediately.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <label className="glass-inset flex cursor-pointer items-start gap-2.5 rounded-2xl p-3">
                <input
                  type="radio"
                  name="blockMode"
                  checked={blockMode === 'wan'}
                  onChange={() => setBlockMode('wan')}
                  className="mt-0.5 accent-rose-600"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Block Internet (WAN Only)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Drops forwarded internet traffic by MAC/IP while keeping LAN visibility.
                  </div>
                </div>
              </label>

              <label className="glass-inset flex cursor-pointer items-start gap-2.5 rounded-2xl p-3">
                <input
                  type="radio"
                  name="blockMode"
                  checked={blockMode === 'full'}
                  onChange={() => setBlockMode('full')}
                  className="mt-0.5 accent-rose-600"
                />
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Full Network &amp; Wi-Fi Disconnect
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Blocks WAN + router access and sends Wi-Fi deauth kick where supported.
                  </div>
                </div>
              </label>
            </div>

            {policyError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{policyError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={policyBusy}
                onClick={() => setBlockTarget(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={policyBusy}
                onClick={() => void handleConfirmBlock()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-500 disabled:opacity-60"
              >
                <Ban className="h-3.5 w-3.5" />
                {policyBusy ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
