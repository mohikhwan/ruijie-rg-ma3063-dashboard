import React, { useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  Cable,
  CheckCircle2,
  Clock,
  Globe,
  MoreHorizontal,
  Network,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
} from 'lucide-react'
import type {
  DashboardSnapshot,
  DeviceIconKind,
  DhcpAclMode,
  DhcpBlacklistEntry,
  DhcpClient,
  StaticDhcpLease,
  TelemetryPoint,
} from '../types/dashboard'
import type { SaveDeviceMetaPayload } from '../services/api'
import {
  DEVICE_ICON_OPTIONS,
  getClientDisplayName,
  resolveClientIcon,
} from '../utils/deviceIcons'
import { formatMbps, formatShortUptime } from '../utils/format'
import { DualThroughputChart, Sparkline } from './Charts'

interface NetworkViewProps {
  snapshot: DashboardSnapshot
  history: TelemetryPoint[]
  searchQuery: string
  onTrustDevice?: (client: DhcpClient) => Promise<void>
  onUntrustDevice?: (mac: string) => Promise<void>
  onTrustAllDevices?: () => Promise<void>
  onBindStaticLease?: (payload: {
    mac: string
    ip: string
    name?: string
    currentIp?: string
  }) => Promise<{ ok: boolean; error?: string }>
  onUnbindStaticLease?: (payload: {
    mac?: string
    sectionId?: string
    label?: string
  }) => Promise<{ ok: boolean; error?: string }>
  onSetDhcpAclMode?: (payload: {
    mode: DhcpAclMode
    autoWhitelistAdmin?: boolean
    force?: boolean
  }) => Promise<{ ok: boolean; error?: string }>
  onAddDhcpBlacklist?: (payload: {
    mac: string
    name?: string
    note?: string
  }) => Promise<{ ok: boolean; error?: string }>
  onRemoveDhcpBlacklist?: (payload: {
    mac: string
    label?: string
  }) => Promise<{ ok: boolean; error?: string }>
  onWhitelistAllClients?: (payload?: {
    includeIdle?: boolean
  }) => Promise<{ ok: boolean; added?: number; error?: string }>
  onSaveDeviceMeta?: (payload: SaveDeviceMetaPayload) => Promise<boolean>
}

type ClientFilter = 'all' | 'online' | 'static' | 'blacklisted' | 'untrusted' | '5G' | '2.4G' | 'lan'

interface PinModalState {
  mac: string
  ip: string
  name: string
  currentIp?: string
  isUpdate: boolean
  fromBlacklist?: boolean
}

interface UnpinModalState {
  mac: string
  sectionId?: string
  ip: string
  label: string
}

interface BlacklistModalState {
  mac: string
  name: string
  note: string
  hasStaticLease: boolean
}

interface ManualAclModalState {
  tab: 'whitelist' | 'blacklist'
  mac: string
  ip: string
  name: string
  note: string
}

interface ActionMenuState {
  client: DhcpClient
  top: number
  right: number
  openUpward: boolean
}

function getConnectionBadge(client: DhcpClient): {
  kind: 'wifi' | 'lan' | 'other'
  label: string
  subTag?: string
  className: string
} {
  if (client.connectionType === 'wifi') {
    const band = (client.band || '').toLowerCase()
    if (band.includes('5')) {
      return {
        kind: 'wifi',
        label: `WiFi ${client.band}`,
        className:
          'bg-sky-500/15 text-sky-700 ring-1 ring-inset ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300',
      }
    }
    if (band.includes('2.4')) {
      return {
        kind: 'wifi',
        label: `WiFi ${client.band}`,
        className:
          'bg-amber-500/15 text-amber-700 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300',
      }
    }
    return {
      kind: 'wifi',
      label: client.band ? `WiFi ${client.band}` : 'WiFi',
      className:
        'bg-cyan-500/15 text-cyan-700 ring-1 ring-inset ring-cyan-500/20 dark:bg-cyan-500/15 dark:text-cyan-300',
    }
  }

  if (client.connectionType === 'lan') {
    const baseLabel = `LAN${client.port ? ` Port ${client.port}` : ''}`
    const speed = client.linkSpeedMbps ?? 0
    if (speed >= 1000) {
      return {
        kind: 'lan',
        label: baseLabel,
        subTag: 'GbE',
        className:
          'bg-emerald-500/15 text-emerald-700 ring-1 ring-inset ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300',
      }
    }
    if (speed > 0) {
      return {
        kind: 'lan',
        label: baseLabel,
        subTag: 'FE',
        className:
          'bg-violet-500/15 text-violet-700 ring-1 ring-inset ring-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300',
      }
    }
    return {
      kind: 'lan',
      label: baseLabel,
      className:
        'bg-slate-500/12 text-slate-600 ring-1 ring-inset ring-slate-500/15 dark:bg-white/10 dark:text-slate-300',
    }
  }

  return {
    kind: 'other',
    label: client.interface,
    className:
      'bg-slate-500/12 text-slate-600 ring-1 ring-inset ring-slate-500/15 dark:bg-white/10 dark:text-slate-300',
  }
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
  onBindStaticLease,
  onUnbindStaticLease,
  onSetDhcpAclMode,
  onAddDhcpBlacklist,
  onRemoveDhcpBlacklist,
  onWhitelistAllClients,
  onSaveDeviceMeta,
}) => {
  const [clientFilter, setClientFilter] = useState<ClientFilter>('all')
  const [trustingAll, setTrustingAll] = useState(false)
  const [editingClient, setEditingClient] = useState<DhcpClient | null>(null)
  const [aliasInput, setAliasInput] = useState('')
  const [iconInput, setIconInput] = useState<DeviceIconKind | ''>('')
  const [notesInput, setNotesInput] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const [pinModal, setPinModal] = useState<PinModalState | null>(null)
  const [unpinModal, setUnpinModal] = useState<UnpinModalState | null>(null)
  const [blacklistModal, setBlacklistModal] = useState<BlacklistModalState | null>(null)
  const [whitelistModeModal, setWhitelistModeModal] = useState(false)
  const [autoWhitelistAdmin, setAutoWhitelistAdmin] = useState(true)
  const [manualAclModal, setManualAclModal] = useState<ManualAclModalState | null>(null)
  const [leaseBusy, setLeaseBusy] = useState(false)
  const [aclBusy, setAclBusy] = useState(false)
  const [leaseError, setLeaseError] = useState<string | null>(null)
  const [aclError, setAclError] = useState<string | null>(null)
  const [actionMenu, setActionMenu] = useState<ActionMenuState | null>(null)
  const { interfaces, clients } = snapshot
  const staticLeases: StaticDhcpLease[] = snapshot.staticLeases ?? []
  const dhcpAcl = snapshot.dhcpAccessControl ?? {
    mode: 'disabled' as DhcpAclMode,
    dynamicDhcp: true,
    lanDhcpSection: 'lan',
    whitelistCount: staticLeases.length,
    blacklistCount: 0,
    blacklist: [] as DhcpBlacklistEntry[],
    adminIp: null,
    adminMac: null,
  }
  const aclMode: DhcpAclMode = dhcpAcl.mode
  const blacklistEntries: DhcpBlacklistEntry[] = dhcpAcl.blacklist ?? []
  const blacklistMacSet = new Set(blacklistEntries.map((item) => item.mac.toUpperCase()))

  const isClientBlacklisted = (c: DhcpClient) =>
    Boolean(c.dhcpBlacklisted || blacklistMacSet.has(c.mac.toUpperCase()))

  const isClientStatic = (c: DhcpClient) =>
    !isClientBlacklisted(c) && Boolean(c.staticLease || c.leaseExpires === 'Static Lease')

  const openEditModal = (client: DhcpClient) => {
    setEditingClient(client)
    setAliasInput(client.alias || '')
    setIconInput(client.icon || '')
    setNotesInput(client.notes || '')
  }

  useEffect(() => {
    if (!editingClient) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingClient(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editingClient])

  useEffect(() => {
    if (!actionMenu) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionMenu(null)
    }
    const onDismiss = () => setActionMenu(null)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onDismiss)
    window.addEventListener('scroll', onDismiss, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onDismiss)
      window.removeEventListener('scroll', onDismiss, true)
    }
  }, [actionMenu])

  const openActionMenu = (e: React.MouseEvent<HTMLButtonElement>, client: DhcpClient) => {
    e.stopPropagation()
    if (actionMenu && actionMenu.client.mac.toUpperCase() === client.mac.toUpperCase()) {
      setActionMenu(null)
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const openUpward = spaceBelow < 320 && rect.top > 260
    setActionMenu({
      client,
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUpward,
    })
  }

  const handleSubmitMeta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingClient || !onSaveDeviceMeta) return
    setSavingMeta(true)
    const ok = await onSaveDeviceMeta({
      mac: editingClient.mac,
      alias: aliasInput.trim(),
      icon: iconInput || undefined,
      notes: notesInput.trim(),
    })
    setSavingMeta(false)
    if (ok) setEditingClient(null)
  }

  const handleClearMeta = async () => {
    if (!editingClient || !onSaveDeviceMeta) return
    setSavingMeta(true)
    const ok = await onSaveDeviceMeta({
      mac: editingClient.mac,
      clear: true,
    })
    setSavingMeta(false)
    if (ok) setEditingClient(null)
  }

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
    if (clientFilter === 'static' && !isClientStatic(c)) return false
    if (clientFilter === 'blacklisted' && !isClientBlacklisted(c)) return false
    if (clientFilter === 'untrusted' && c.trusted !== false) return false
    if (clientFilter === '5G' && c.band !== '5G') return false
    if (clientFilter === '2.4G' && c.band !== '2.4G') return false
    if (clientFilter === 'lan' && c.connectionType !== 'lan') return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      c.hostname.toLowerCase().includes(q) ||
      (c.alias ?? '').toLowerCase().includes(q) ||
      (c.notes ?? '').toLowerCase().includes(q) ||
      c.ip.includes(q) ||
      (c.staticLeaseIp ?? '').includes(q) ||
      c.mac.toLowerCase().includes(q) ||
      (c.ssid ?? '').toLowerCase().includes(q) ||
      (c.band ?? '').toLowerCase().includes(q)
    )
  })

  const clientMacSet = new Set(clients.map((c) => c.mac.toUpperCase()))
  const offlineStaticLeases = staticLeases.filter((lease) => {
    if (clientMacSet.has(lease.mac.toUpperCase())) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      (lease.name ?? '').toLowerCase().includes(q) ||
      lease.ip.includes(q) ||
      lease.mac.toLowerCase().includes(q)
    )
  })

  const filteredBlacklistEntries = blacklistEntries.filter((entry) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      (entry.name ?? '').toLowerCase().includes(q) ||
      (entry.note ?? '').toLowerCase().includes(q) ||
      entry.mac.toLowerCase().includes(q)
    )
  })

  const activeCount = clients.filter((c) => c.active).length
  const staticCount = clients.filter(isClientStatic).length
  const totalWhitelistedCount = staticLeases.length
  const blacklistedCount = blacklistEntries.length
  const untrustedCount = clients.filter((c) => c.trusted === false).length
  const unpinnedOnlineCount = clients.filter(
    (c) => c.active && !isClientStatic(c) && !isClientBlacklisted(c)
  ).length
  const adminMacUpper = dhcpAcl.adminMac ? dhcpAcl.adminMac.toUpperCase() : null
  const isAdminWhitelisted = adminMacUpper
    ? staticLeases.some((l) => l.mac.toUpperCase() === adminMacUpper)
    : false
  const wanIface = interfaces.find((i) => i.id === 'wan')
  const lanCidr =
    snapshot.interfaces.find((i) => i.id === 'lan')?.ipv4 || snapshot.system.routerIp
  const lanPrefixHint = (snapshot.system.routerIp || '192.168.1.1')
    .split('.')
    .slice(0, 3)
    .join('.')

  const openPinForClient = (client: DhcpClient, fromBlacklist = false) => {
    setLeaseError(null)
    const defaultName =
      client.staticLeaseName ||
      (client.hostname && client.hostname !== client.ip ? client.hostname : '')
    setPinModal({
      mac: client.mac,
      ip: client.staticLeaseIp || client.ip,
      name: defaultName,
      currentIp: client.ip,
      isUpdate: Boolean(client.staticLease) && !fromBlacklist,
      fromBlacklist,
    })
  }

  const handleConfirmPin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pinModal || !onBindStaticLease) return
    setLeaseBusy(true)
    setLeaseError(null)
    const res = await onBindStaticLease({
      mac: pinModal.mac,
      ip: pinModal.ip.trim(),
      name: pinModal.name.trim() || undefined,
      currentIp: pinModal.currentIp,
    })
    setLeaseBusy(false)
    if (res.ok) {
      setPinModal(null)
    } else {
      setLeaseError(res.error || 'Failed to save static DHCP lease.')
    }
  }

  const handleConfirmUnpin = async () => {
    if (!unpinModal || !onUnbindStaticLease) return
    setLeaseBusy(true)
    setLeaseError(null)
    const res = await onUnbindStaticLease({
      mac: unpinModal.mac,
      sectionId: unpinModal.sectionId,
      label: unpinModal.label,
    })
    setLeaseBusy(false)
    if (res.ok) {
      setUnpinModal(null)
    } else {
      setLeaseError(res.error || 'Failed to remove static DHCP lease.')
    }
  }

  const handleSwitchAclMode = async (nextMode: DhcpAclMode) => {
    if (!onSetDhcpAclMode || nextMode === aclMode || aclBusy) return
    setAclError(null)
    if (nextMode === 'whitelist') {
      setAutoWhitelistAdmin(true)
      setWhitelistModeModal(true)
      return
    }
    setAclBusy(true)
    const res = await onSetDhcpAclMode({ mode: nextMode })
    setAclBusy(false)
    if (!res.ok) {
      setAclError(res.error || 'Failed to update DHCP access control mode.')
    }
  }

  const handleConfirmWhitelistMode = async () => {
    if (!onSetDhcpAclMode) return
    setAclBusy(true)
    setAclError(null)
    const res = await onSetDhcpAclMode({
      mode: 'whitelist',
      autoWhitelistAdmin,
    })
    setAclBusy(false)
    if (res.ok) {
      setWhitelistModeModal(false)
    } else {
      setAclError(res.error || 'Failed to enable Whitelist mode.')
    }
  }

  const handleConfirmBlacklist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!blacklistModal || !onAddDhcpBlacklist) return
    setAclBusy(true)
    setAclError(null)
    const res = await onAddDhcpBlacklist({
      mac: blacklistModal.mac,
      name: blacklistModal.name.trim() || undefined,
      note: blacklistModal.note.trim() || undefined,
    })
    setAclBusy(false)
    if (res.ok) {
      setBlacklistModal(null)
    } else {
      setAclError(res.error || 'Failed to blacklist MAC address.')
    }
  }

  const handleQuickRemoveBlacklist = async (mac: string, label?: string) => {
    if (!onRemoveDhcpBlacklist || aclBusy) return
    setAclBusy(true)
    setAclError(null)
    const res = await onRemoveDhcpBlacklist({ mac, label })
    setAclBusy(false)
    if (!res.ok) {
      setAclError(res.error || 'Failed to remove MAC from blacklist.')
    }
  }

  const handleWhitelistAllOnline = async () => {
    if (!onWhitelistAllClients || aclBusy) return
    setAclBusy(true)
    setAclError(null)
    const res = await onWhitelistAllClients({ includeIdle: false })
    setAclBusy(false)
    if (!res.ok) {
      setAclError(res.error || 'Failed to whitelist online devices.')
    }
  }

  const handleConfirmManualAcl = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualAclModal) return
    setAclBusy(true)
    setAclError(null)
    if (manualAclModal.tab === 'whitelist') {
      if (!onBindStaticLease) {
        setAclBusy(false)
        return
      }
      const res = await onBindStaticLease({
        mac: manualAclModal.mac.trim(),
        ip: manualAclModal.ip.trim(),
        name: manualAclModal.name.trim() || undefined,
      })
      setAclBusy(false)
      if (res.ok) {
        setManualAclModal(null)
      } else {
        setAclError(res.error || 'Failed to add MAC to Whitelist / Static DHCP.')
      }
    } else {
      if (!onAddDhcpBlacklist) {
        setAclBusy(false)
        return
      }
      const res = await onAddDhcpBlacklist({
        mac: manualAclModal.mac.trim(),
        name: manualAclModal.name.trim() || undefined,
        note: manualAclModal.note.trim() || undefined,
      })
      setAclBusy(false)
      if (res.ok) {
        setManualAclModal(null)
      } else {
        setAclError(res.error || 'Failed to add MAC to DHCP Blacklist.')
      }
    }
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
                  {
                    id: 'static',
                    label: staticCount > 0 ? `Static / Whitelist (${staticCount})` : 'Static / Whitelist',
                  },
                  {
                    id: 'blacklisted',
                    label: blacklistedCount > 0 ? `Blacklisted (${blacklistedCount})` : 'Blacklisted',
                  },
                  { id: 'untrusted', label: untrustedCount > 0 ? `Untrusted (${untrustedCount})` : 'Untrusted' },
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

        {/* DHCP MAC Whitelist / Blacklist Access Control Strip */}
        {onSetDhcpAclMode && (
          <div className="glass-inset mb-4 rounded-2xl p-3.5 sm:p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                    aclMode === 'whitelist'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : aclMode === 'blacklist'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {aclMode === 'whitelist' ? (
                    <ShieldCheck className="h-4.5 w-4.5" />
                  ) : aclMode === 'blacklist' ? (
                    <Ban className="h-4.5 w-4.5" />
                  ) : (
                    <Shield className="h-4.5 w-4.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      DHCP MAC Access Control
                    </h4>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        aclMode === 'whitelist'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : aclMode === 'blacklist'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                      }`}
                    >
                      {aclMode === 'whitelist'
                        ? 'Whitelist Only'
                        : aclMode === 'blacklist'
                        ? 'Blacklist Active'
                        : 'Open DHCP'}
                    </span>
                    <span className="font-mono-tabular text-[10.5px] text-slate-400">
                      Whitelisted: <strong className="text-slate-700 dark:text-slate-200">{totalWhitelistedCount}</strong>
                      {' · '}
                      Blacklisted: <strong className="text-slate-700 dark:text-slate-200">{blacklistedCount}</strong>
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {aclMode === 'whitelist'
                      ? 'Strict mode (dynamicdhcp=0): only pinned/whitelisted MACs receive DHCP IPs; unknown & blacklisted devices are denied.'
                      : aclMode === 'blacklist'
                      ? 'Dynamic DHCP is open except for blacklisted MACs (option ignore=1), which are denied DHCP leases.'
                      : 'All LAN/WiFi devices can obtain dynamic DHCP leases. Static IP/MAC bindings remain active.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
                  {(
                    [
                      { id: 'disabled', label: 'Open' },
                      { id: 'blacklist', label: 'Blacklist' },
                      { id: 'whitelist', label: 'Whitelist' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={aclBusy}
                      onClick={() => void handleSwitchAclMode(m.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                        aclMode === m.id
                          ? m.id === 'whitelist'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : m.id === 'blacklist'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {onWhitelistAllClients && unpinnedOnlineCount > 0 && (
                  <button
                    type="button"
                    disabled={aclBusy}
                    onClick={() => void handleWhitelistAllOnline()}
                    title="Pin current IP for all online non-blacklisted clients"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/15 disabled:opacity-50 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Whitelist Online ({unpinnedOnlineCount})
                  </button>
                )}

                {(onBindStaticLease || onAddDhcpBlacklist) && (
                  <button
                    type="button"
                    disabled={aclBusy}
                    onClick={() => {
                      setAclError(null)
                      setManualAclModal({
                        tab: aclMode === 'blacklist' ? 'blacklist' : 'whitelist',
                        mac: '',
                        ip: `${lanPrefixHint}.`,
                        name: '',
                        note: '',
                      })
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/85 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-400/50 hover:text-indigo-600 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:text-indigo-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add MAC
                  </button>
                )}
              </div>
            </div>

            {aclError && !whitelistModeModal && !blacklistModal && !manualAclModal && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{aclError}</span>
              </div>
            )}
          </div>
        )}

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
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {filteredClients.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                    No active or leased clients match the current filter.
                  </td>
                </tr>
              )}
              {filteredClients.map((client) => {
                const Icon = resolveClientIcon(client)
                const displayName = getClientDisplayName(client)
                const hasAlias = Boolean(client.alias && client.alias.trim() !== '' && client.alias.trim() !== client.hostname)
                const isWifi = client.connectionType === 'wifi'
                const connBadge = getConnectionBadge(client)
                const isMenuOpen =
                  actionMenu !== null &&
                  actionMenu.client.mac.toUpperCase() === client.mac.toUpperCase()
                const hasRowActions = Boolean(
                  onSaveDeviceMeta ||
                    onBindStaticLease ||
                    onUnbindStaticLease ||
                    onAddDhcpBlacklist ||
                    onRemoveDhcpBlacklist ||
                    onTrustDevice ||
                    onUntrustDevice
                )
                return (
                  <tr
                    key={`${client.ip}-${client.mac}`}
                    className="group transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                          <Icon className="h-4 w-4" />
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                              client.active ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="max-w-[175px] truncate font-semibold text-slate-800 dark:text-slate-100">
                              {displayName}
                            </span>
                            {onSaveDeviceMeta && (
                              <button
                                type="button"
                                onClick={() => openEditModal(client)}
                                title="Rename device & set icon"
                                aria-label={`Rename ${displayName}`}
                                className="rounded-md p-0.5 text-slate-400 opacity-70 transition-all hover:bg-slate-900/5 hover:text-sky-600 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:bg-white/10 dark:hover:text-sky-400"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {client.isCurrentAdmin && (
                              <span className="inline-flex shrink-0 items-center rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                                This Device
                              </span>
                            )}
                            {client.trusted === false && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="h-2.5 w-2.5" />
                                New
                              </span>
                            )}
                          </div>
                          {(hasAlias || client.notes) && (
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                              {hasAlias && (
                                <span className="font-mono-tabular max-w-[140px] truncate">
                                  {client.hostname}
                                </span>
                              )}
                              {hasAlias && client.notes && <span>·</span>}
                              {client.notes && (
                                <span className="max-w-[140px] truncate text-slate-500 dark:text-slate-400">
                                  {client.notes}
                                </span>
                              )}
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
                      {connBadge.kind === 'wifi' ? (
                        <div className="flex flex-col">
                          <span
                            className={`inline-flex w-fit items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold ${connBadge.className}`}
                          >
                            <Wifi className="h-3 w-3" />
                            {connBadge.label}
                          </span>
                          {client.ssid && (
                            <span className="mt-0.5 text-[10.5px] text-slate-400">{client.ssid}</span>
                          )}
                        </div>
                      ) : connBadge.kind === 'lan' ? (
                        <span
                          className={`inline-flex w-fit items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold ${connBadge.className}`}
                        >
                          <Cable className="h-3 w-3" />
                          <span>{connBadge.label}</span>
                          {connBadge.subTag && (
                            <span className="font-mono-tabular rounded bg-black/5 px-1 py-[1px] text-[9.5px] font-bold tracking-tight dark:bg-white/10">
                              {connBadge.subTag}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-slate-500">{connBadge.label}</span>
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
                        <span
                          className={`font-semibold ${
                            client.linkSpeedMbps >= 1000
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-violet-700 dark:text-violet-300'
                          }`}
                        >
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
                      {isClientBlacklisted(client) ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                            <Ban className="h-3 w-3" />
                            Blacklisted
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {aclMode === 'disabled' ? 'Saved (paused)' : 'DHCP ignored'}
                          </span>
                        </div>
                      ) : isClientStatic(client) ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                              aclMode === 'whitelist'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            <Pin className="h-3 w-3" />
                            {aclMode === 'whitelist' ? 'Whitelisted' : 'Static'}
                          </span>
                          {client.staticLeaseIp && client.staticLeaseIp !== client.ip && (
                            <span className="font-mono-tabular text-[10px] text-amber-600 dark:text-amber-400">
                              Pinned → {client.staticLeaseIp}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="rounded-lg bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
                            {client.leaseExpires}
                          </span>
                          {aclMode === 'whitelist' && (
                            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              Not whitelisted
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          client.active
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200/70 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            client.active ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-500'
                          }`}
                        />
                        {client.active ? 'Online' : 'Idle'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      {hasRowActions ? (
                        <button
                          type="button"
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          aria-label={`Actions for ${displayName}`}
                          onClick={(e) => openActionMenu(e, client)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                            isMenuOpen
                              ? 'border-sky-400/60 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200/80 bg-white/75 text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-800 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                          }`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Statically bound offline devices (present in /etc/config/dhcp but not active/leased) */}
        {offlineStaticLeases.length > 0 && (clientFilter === 'all' || clientFilter === 'static') && (
          <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-white/10">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Pin className="h-3.5 w-3.5 text-indigo-500" />
                Offline Static / Whitelisted DHCP Bindings ({offlineStaticLeases.length})
              </span>
              <span className="text-[11px] text-slate-400">Stored in /etc/config/dhcp</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {offlineStaticLeases.map((lease) => (
                <div
                  key={`${lease.sectionId}-${lease.mac}`}
                  className="glass-inset flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {lease.name || lease.ip}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-sky-700 dark:text-sky-300">
                      {lease.ip}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-slate-400">{lease.mac}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {onBindStaticLease && (
                      <button
                        type="button"
                        onClick={() => {
                          setLeaseError(null)
                          setPinModal({
                            mac: lease.mac,
                            ip: lease.ip,
                            name: lease.name || '',
                            isUpdate: true,
                          })
                        }}
                        className="rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:border-indigo-400/50 hover:text-indigo-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                      >
                        Edit
                      </button>
                    )}
                    {onUnbindStaticLease && (
                      <button
                        type="button"
                        onClick={() => {
                          setLeaseError(null)
                          setUnpinModal({
                            mac: lease.mac,
                            sectionId: lease.sectionId,
                            ip: lease.ip,
                            label: lease.name || lease.ip,
                          })
                        }}
                        title="Remove static lease"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <PinOff className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DHCP Blacklisted MACs Panel */}
        {filteredBlacklistEntries.length > 0 &&
          (clientFilter === 'all' || clientFilter === 'blacklisted') && (
            <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-white/10">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Ban className="h-3.5 w-3.5 text-rose-500" />
                  DHCP Blacklisted MACs ({filteredBlacklistEntries.length})
                </span>
                <span className="text-[11px] text-slate-400">
                  {aclMode === 'disabled'
                    ? 'Paused while Open DHCP mode is active'
                    : 'Enforced via uci dhcp option ignore=1'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredBlacklistEntries.map((entry) => (
                  <div
                    key={entry.mac}
                    className="glass-inset flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                          {entry.name || entry.mac}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                            aclMode === 'disabled'
                              ? 'bg-slate-200/80 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {aclMode === 'disabled' ? 'Paused' : 'Denied'}
                        </span>
                      </div>
                      <div className="font-mono-tabular text-[10.5px] text-rose-600 dark:text-rose-400">
                        {entry.mac}
                      </div>
                      {entry.note && (
                        <div className="truncate text-[10px] text-slate-400">{entry.note}</div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {onBindStaticLease && (
                        <button
                          type="button"
                          onClick={() => {
                            setLeaseError(null)
                            setPinModal({
                              mac: entry.mac,
                              ip: `${lanPrefixHint}.`,
                              name: entry.name || '',
                              isUpdate: false,
                              fromBlacklist: true,
                            })
                          }}
                          title="Move from blacklist to static DHCP whitelist"
                          className="rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:border-emerald-400/50 hover:text-emerald-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                        >
                          Whitelist
                        </button>
                      )}
                      {onRemoveDhcpBlacklist && (
                        <button
                          type="button"
                          disabled={aclBusy}
                          onClick={() =>
                            void handleQuickRemoveBlacklist(entry.mac, entry.name || entry.mac)
                          }
                          title="Remove from DHCP blacklist"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
      </section>

      {/* Floating Grouped Client Actions Menu (⋯) */}
      {actionMenu && (() => {
        const liveClient =
          clients.find((c) => c.mac.toUpperCase() === actionMenu.client.mac.toUpperCase()) ??
          actionMenu.client
        const displayName = getClientDisplayName(liveClient)
        const blacklisted = isClientBlacklisted(liveClient)
        const isStatic = isClientStatic(liveClient)
        const disableUnpinAdmin = aclMode === 'whitelist' && Boolean(liveClient.isCurrentAdmin)
        const disableBlacklistAdmin = Boolean(liveClient.isCurrentAdmin)

        return (
          <div
            className="fixed inset-0 z-40"
            onClick={() => setActionMenu(null)}
          >
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              style={{
                top: actionMenu.top,
                right: actionMenu.right,
                transform: actionMenu.openUpward ? 'translateY(-100%)' : undefined,
              }}
              className="glass-panel-strong fixed z-50 max-h-[calc(100vh-24px)] w-64 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/[0.97] p-1.5 shadow-2xl dark:border-white/12 dark:bg-slate-900/[0.97]"
            >
              {/* Menu Header */}
              <div className="border-b border-slate-200/70 px-2.5 py-2 dark:border-white/10">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {displayName}
                </div>
                <div className="font-mono-tabular text-[10.5px] text-slate-400">
                  {liveClient.ip} · {liveClient.mac}
                </div>
              </div>

              {/* Group 1: Identity */}
              {onSaveDeviceMeta && (
                <div className="py-1">
                  <div className="px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Device Identity
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActionMenu(null)
                      openEditModal(liveClient)
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]"
                  >
                    <Pencil className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Rename &amp; Set Icon
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Custom alias, category icon &amp; note
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* Group 2: DHCP Lease */}
              {(onBindStaticLease || onUnbindStaticLease) && (
                <div className="border-t border-slate-200/70 py-1 dark:border-white/10">
                  <div className="px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    DHCP Lease
                  </div>
                  {blacklisted ? (
                    onBindStaticLease && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionMenu(null)
                          openPinForClient(liveClient, true)
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-indigo-500/10"
                      >
                        <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                            Whitelist &amp; Pin Static IP
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            Unblock and reserve a static IPv4
                          </div>
                        </div>
                      </button>
                    )
                  ) : isStatic ? (
                    <>
                      {onBindStaticLease && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionMenu(null)
                            openPinForClient(liveClient)
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]"
                        >
                          <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              Edit Static IP
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              Change pinned IP or DHCP hostname
                            </div>
                          </div>
                        </button>
                      )}
                      {onUnbindStaticLease && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={disableUnpinAdmin}
                          onClick={() => {
                            setActionMenu(null)
                            setLeaseError(null)
                            setUnpinModal({
                              mac: liveClient.mac,
                              ip: liveClient.staticLeaseIp || liveClient.ip,
                              label: liveClient.alias || liveClient.staticLeaseName || liveClient.hostname,
                            })
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <PinOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                              Unpin Static IP
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              {disableUnpinAdmin
                                ? 'Locked while Whitelist mode is active'
                                : 'Release static IP reservation'}
                            </div>
                          </div>
                        </button>
                      )}
                    </>
                  ) : (
                    onBindStaticLease && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionMenu(null)
                          openPinForClient(liveClient)
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]"
                      >
                        <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {aclMode === 'whitelist' ? 'Whitelist & Pin IP' : 'Pin Static IP'}
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            Lock {liveClient.ip} in /etc/config/dhcp
                          </div>
                        </div>
                      </button>
                    )
                  )}
                </div>
              )}

              {/* Group 3: Access & Security */}
              {(onTrustDevice || onUntrustDevice || onAddDhcpBlacklist || onRemoveDhcpBlacklist) && (
                <div className="border-t border-slate-200/70 py-1 dark:border-white/10">
                  <div className="px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Access &amp; Security
                  </div>
                  {liveClient.trusted === false && onTrustDevice ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionMenu(null)
                        void onTrustDevice(liveClient)
                      }}
                      className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-emerald-500/10"
                    >
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          Mark as Trusted
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          Approve new device &amp; clear alert badge
                        </div>
                      </div>
                    </button>
                  ) : liveClient.trusted === true && onUntrustDevice ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionMenu(null)
                        void onUntrustDevice(liveClient.mac)
                      }}
                      className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-amber-500/10"
                    >
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Mark as Untrusted
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          Flag device as unverified / new
                        </div>
                      </div>
                    </button>
                  ) : null}

                  {blacklisted
                    ? onRemoveDhcpBlacklist && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={aclBusy}
                          onClick={() => {
                            setActionMenu(null)
                            void handleQuickRemoveBlacklist(liveClient.mac, displayName)
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-emerald-500/10 disabled:opacity-50"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              Remove from Blacklist
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              Allow DHCP lease requests again
                            </div>
                          </div>
                        </button>
                      )
                    : onAddDhcpBlacklist && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={disableBlacklistAdmin}
                          onClick={() => {
                            setActionMenu(null)
                            setAclError(null)
                            setBlacklistModal({
                              mac: liveClient.mac,
                              name:
                                liveClient.alias ||
                                liveClient.staticLeaseName ||
                                (liveClient.hostname !== liveClient.ip ? liveClient.hostname : ''),
                              note: liveClient.notes || '',
                              hasStaticLease: isStatic,
                            })
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                              Blacklist from DHCP
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              {disableBlacklistAdmin
                                ? 'Protected (current admin device)'
                                : 'Deny future DHCP IP leases'}
                            </div>
                          </div>
                        </button>
                      )}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Pin / Edit Static DHCP Lease Modal */}
      {pinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !leaseBusy && setPinModal(null)}
        >
          <form
            onSubmit={handleConfirmPin}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  <Pin className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {pinModal.fromBlacklist
                      ? 'Move to DHCP Whitelist (Static Lease)'
                      : pinModal.isUpdate
                      ? 'Update Static DHCP Lease'
                      : 'Pin Static DHCP Lease'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Bind IPv4 to MAC in OpenWrt <span className="font-mono-tabular">/etc/config/dhcp</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={leaseBusy}
                onClick={() => setPinModal(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">MAC Address</span>
                <input
                  value={pinModal.mac}
                  readOnly
                  className="font-mono-tabular mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 py-2 text-xs text-slate-500 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Static IPv4 Address{' '}
                  <span className="font-mono-tabular font-normal text-slate-400">({lanCidr})</span>
                </span>
                <input
                  required
                  value={pinModal.ip}
                  onChange={(e) => setPinModal({ ...pinModal, ip: e.target.value })}
                  placeholder="192.168.1.100"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Hostname <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={pinModal.name}
                  onChange={(e) => setPinModal({ ...pinModal, name: e.target.value })}
                  placeholder="e.g. mini-server-1"
                  maxLength={63}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              {pinModal.currentIp && pinModal.ip.trim() !== pinModal.currentIp && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Changing IP from <strong className="font-mono-tabular">{pinModal.currentIp}</strong> takes
                    effect when the client renews its DHCP lease or reconnects to Wi-Fi/LAN.
                  </span>
                </div>
              )}

              {leaseError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{leaseError}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={leaseBusy}
                onClick={() => setPinModal(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={leaseBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60"
              >
                <Pin className="h-3.5 w-3.5" />
                {leaseBusy
                  ? 'Saving...'
                  : pinModal.isUpdate
                  ? 'Update Lease'
                  : 'Pin Static IP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Unpin Static DHCP Lease Modal */}
      {unpinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !leaseBusy && setUnpinModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-sm rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <PinOff className="h-4.5 w-4.5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Unpin Static DHCP Lease?
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Remove the IP/MAC binding for{' '}
                  <strong className="text-slate-800 dark:text-slate-100">{unpinModal.label}</strong> (
                  <span className="font-mono-tabular">{unpinModal.ip}</span> /{' '}
                  <span className="font-mono-tabular">{unpinModal.mac}</span>)? The device will receive a
                  dynamic IP on future renewals.
                  {aclMode === 'whitelist' && (
                    <span className="mt-1 block font-medium text-amber-600 dark:text-amber-400">
                      Whitelist mode is active: removing this binding will deny future DHCP leases to this device.
                    </span>
                  )}
                </p>
              </div>
            </div>

            {leaseError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{leaseError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={leaseBusy}
                onClick={() => setUnpinModal(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={leaseBusy}
                onClick={() => void handleConfirmUnpin()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-500 disabled:opacity-60"
              >
                <PinOff className="h-3.5 w-3.5" />
                {leaseBusy ? 'Removing...' : 'Unpin Lease'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Enable DHCP Whitelist Mode Modal */}
      {whitelistModeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !aclBusy && setWhitelistModeModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Enable DHCP Whitelist Mode?
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sets <span className="font-mono-tabular">dhcp.{dhcpAcl.lanDhcpSection}.dynamicdhcp=&apos;0&apos;</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setWhitelistModeModal(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>
                In <strong>Whitelist Only</strong> mode, <span className="font-mono-tabular">dnsmasq</span> disables
                dynamic IP allocation. Only devices with a <strong>Static DHCP Lease</strong> ({totalWhitelistedCount}{' '}
                currently configured) will be assigned IP addresses.
              </p>

              {unpinnedOnlineCount > 0 && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="space-y-1.5">
                    <p>
                      <strong>{unpinnedOnlineCount}</strong> currently online device(s) are not yet whitelisted
                      and will fail to renew DHCP leases once their current lease expires.
                    </p>
                    {onWhitelistAllClients && (
                      <button
                        type="button"
                        disabled={aclBusy}
                        onClick={() => void handleWhitelistAllOnline()}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Whitelist All Online Devices First
                      </button>
                    )}
                  </div>
                </div>
              )}

              {dhcpAcl.adminIp && (
                <label className="glass-inset flex cursor-pointer items-start gap-2.5 rounded-2xl p-3">
                  <input
                    type="checkbox"
                    checked={isAdminWhitelisted || autoWhitelistAdmin}
                    disabled={isAdminWhitelisted}
                    onChange={(e) => setAutoWhitelistAdmin(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                  <span className="text-[11px] leading-relaxed">
                    <strong className="text-slate-800 dark:text-slate-100">
                      Self-lockout protection
                    </strong>
                    {isAdminWhitelisted ? (
                      <span className="block text-emerald-600 dark:text-emerald-400">
                        This admin device (<span className="font-mono-tabular">{dhcpAcl.adminIp}</span>
                        {dhcpAcl.adminMac ? ` / ${dhcpAcl.adminMac}` : ''}) is already whitelisted.
                      </span>
                    ) : (
                      <span className="block text-slate-500 dark:text-slate-400">
                        Automatically pin this admin device (
                        <span className="font-mono-tabular">{dhcpAcl.adminIp}</span>
                        {dhcpAcl.adminMac ? ` / ${dhcpAcl.adminMac}` : ''}) to the whitelist before enabling.
                      </span>
                    )}
                  </span>
                </label>
              )}

              {aclError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{aclError}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setWhitelistModeModal(false)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => void handleConfirmWhitelistMode()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {aclBusy ? 'Applying...' : 'Enable Whitelist Mode'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Blacklist Client Modal */}
      {blacklistModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !aclBusy && setBlacklistModal(null)}
        >
          <form
            onSubmit={handleConfirmBlacklist}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                  <Ban className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Add MAC to DHCP Blacklist
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Configures <span className="font-mono-tabular">option ignore &apos;1&apos;</span> in{' '}
                    <span className="font-mono-tabular">/etc/config/dhcp</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setBlacklistModal(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">MAC Address</span>
                <input
                  value={blacklistModal.mac}
                  readOnly
                  className="font-mono-tabular mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 py-2 text-xs text-slate-500 outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Label / Hostname <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={blacklistModal.name}
                  onChange={(e) => setBlacklistModal({ ...blacklistModal, name: e.target.value })}
                  placeholder="e.g. unknown-phone"
                  maxLength={63}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-rose-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Reason / Note <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={blacklistModal.note}
                  onChange={(e) => setBlacklistModal({ ...blacklistModal, note: e.target.value })}
                  placeholder="e.g. Unauthorized device"
                  maxLength={120}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-rose-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              {blacklistModal.hasStaticLease && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    This device currently has a static DHCP lease. Blacklisting it will replace its static
                    IP reservation with a DHCP ignore rule.
                  </span>
                </div>
              )}

              {aclMode === 'disabled' && (
                <div className="flex items-start gap-2 rounded-xl bg-sky-500/10 px-3 py-2 text-[11px] text-sky-700 dark:text-sky-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>DHCP Access Control will automatically switch to Blacklist mode.</span>
                </div>
              )}

              {aclError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{aclError}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setBlacklistModal(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={aclBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-500 disabled:opacity-60"
              >
                <Ban className="h-3.5 w-3.5" />
                {aclBusy ? 'Blocking...' : 'Blacklist MAC'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Add MAC to Whitelist / Blacklist Modal */}
      {manualAclModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => !aclBusy && setManualAclModal(null)}
        >
          <form
            onSubmit={handleConfirmManualAcl}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                    manualAclModal.tab === 'whitelist'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {manualAclModal.tab === 'whitelist' ? (
                    <ShieldCheck className="h-4.5 w-4.5" />
                  ) : (
                    <Ban className="h-4.5 w-4.5" />
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Add DHCP MAC Rule
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pre-register an offline MAC to Whitelist or Blacklist
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setManualAclModal(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setAclError(null)
                  setManualAclModal({ ...manualAclModal, tab: 'whitelist' })
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  manualAclModal.tab === 'whitelist'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Whitelist (Static IP)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAclError(null)
                  setManualAclModal({ ...manualAclModal, tab: 'blacklist' })
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  manualAclModal.tab === 'blacklist'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Blacklist (Deny DHCP)
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">MAC Address</span>
                <input
                  required
                  value={manualAclModal.mac}
                  onChange={(e) => setManualAclModal({ ...manualAclModal, mac: e.target.value })}
                  placeholder="AA:BB:CC:DD:EE:FF"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs uppercase outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              {manualAclModal.tab === 'whitelist' && (
                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Static IPv4 Address{' '}
                    <span className="font-mono-tabular font-normal text-slate-400">({lanCidr})</span>
                  </span>
                  <input
                    required
                    value={manualAclModal.ip}
                    onChange={(e) => setManualAclModal({ ...manualAclModal, ip: e.target.value })}
                    placeholder={`${lanPrefixHint}.150`}
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-emerald-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>
              )}

              <label className="block">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Hostname / Label <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={manualAclModal.name}
                  onChange={(e) => setManualAclModal({ ...manualAclModal, name: e.target.value })}
                  placeholder={
                    manualAclModal.tab === 'whitelist' ? 'e.g. ip-camera-front' : 'e.g. blocked-guest'
                  }
                  maxLength={63}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              {manualAclModal.tab === 'blacklist' && (
                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Reason / Note <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <input
                    value={manualAclModal.note}
                    onChange={(e) => setManualAclModal({ ...manualAclModal, note: e.target.value })}
                    placeholder="e.g. Unauthorized client"
                    maxLength={120}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-rose-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>
              )}

              {aclError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{aclError}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={aclBusy}
                onClick={() => setManualAclModal(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={aclBusy}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-60 ${
                  manualAclModal.tab === 'whitelist'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {manualAclModal.tab === 'whitelist' ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {aclBusy ? 'Saving...' : 'Add to Whitelist'}
                  </>
                ) : (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    {aclBusy ? 'Saving...' : 'Add to Blacklist'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Device Alias & Category Icon Modal */}
      {editingClient && (() => {
        const PreviewIcon = resolveClientIcon({
          hostname: editingClient.hostname,
          alias: aliasInput || undefined,
          icon: iconInput || undefined,
        })
        const hasExistingMeta = Boolean(
          editingClient.alias || editingClient.icon || editingClient.notes
        )
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
              onClick={() => setEditingClient(null)}
            />
            <form
              onSubmit={(e) => void handleSubmitMeta(e)}
              className="glass-panel-strong relative z-10 w-full max-w-md rounded-3xl bg-white/[0.97] p-5 shadow-2xl dark:bg-slate-900/[0.97] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 ring-1 ring-sky-500/20 dark:text-sky-400">
                    <PreviewIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      Rename &amp; Tag Device
                    </h4>
                    <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {editingClient.ip} · {editingClient.mac}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  aria-label="Close modal"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {/* Friendly Alias Input */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Friendly Alias
                    </label>
                    {aliasInput && (
                      <button
                        type="button"
                        onClick={() => setAliasInput('')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset to DHCP ({editingClient.hostname})
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={48}
                    autoFocus
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    placeholder={`e.g. Living Room TV (DHCP: ${editingClient.hostname})`}
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/12 dark:bg-white/[0.06] dark:text-white"
                  />
                </div>

                {/* Category Icon Grid */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Device Category Icon
                    </label>
                    <span className="text-[10.5px] text-slate-400">
                      {iconInput ? DEVICE_ICON_OPTIONS.find((o) => o.id === iconInput)?.label : 'Auto-detected'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
                    <button
                      type="button"
                      onClick={() => setIconInput('')}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[10px] font-medium transition-colors ${
                        iconInput === ''
                          ? 'border-sky-400 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200/80 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="truncate">Auto</span>
                    </button>
                    {DEVICE_ICON_OPTIONS.map((opt) => {
                      const OptIcon = opt.icon
                      const active = iconInput === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIconInput(opt.id)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200/80 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                          }`}
                        >
                          <OptIcon className="h-4 w-4" />
                          <span className="w-full truncate text-center">{opt.label.split(' /')[0]}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Optional Notes */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Short Note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="e.g. Living Room, Work Laptop, Kids iPad"
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/12 dark:bg-white/[0.06] dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
                {hasExistingMeta ? (
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={() => void handleClearMeta()}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                  >
                    Clear All
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingClient(null)}
                    className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className="rounded-xl bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:opacity-60"
                  >
                    {savingMeta ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )
      })()}
    </div>
  )
}
