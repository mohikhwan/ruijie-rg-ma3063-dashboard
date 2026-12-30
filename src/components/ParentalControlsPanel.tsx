import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe,
  Moon,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Save,
  Shield,
  Trash2,
  X,
} from 'lucide-react'
import type {
  DhcpClient,
  ParentalCategoryId,
  ParentalClientSchedule,
  ParentalConfig,
  ParentalResponse,
} from '../types/dashboard'
import { PARENTAL_CATEGORY_PRESETS } from '../services/mockData'
import { getClientDisplayName, resolveClientIcon } from '../utils/deviceIcons'

interface ParentalControlsPanelProps {
  parental: ParentalResponse
  clients: DhcpClient[]
  routerLocalTime?: string
  busy: boolean
  notice: { tone: 'ok' | 'err'; text: string } | null
  onSaveConfig: (next: ParentalConfig) => Promise<boolean>
  onOverrideClient: (mac: string, durationMinutes: number) => Promise<boolean>
  externalModalRequest?: { mac: string; label?: string; nonce: number } | null
  onClearExternalRequest?: () => void
}

const WEEKDAYS = [
  { id: 0, short: 'Sun' },
  { id: 1, short: 'Mon' },
  { id: 2, short: 'Tue' },
  { id: 3, short: 'Wed' },
  { id: 4, short: 'Thu' },
  { id: 5, short: 'Fri' },
  { id: 6, short: 'Sat' },
] as const

const DOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/
const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/

function normalizeMacInput(raw: string): string {
  const clean = raw.trim().replace(/[:-]/g, '').toUpperCase()
  if (clean.length !== 12) return raw.trim().toUpperCase()
  return clean.match(/.{1,2}/g)?.join(':') ?? raw.trim().toUpperCase()
}

function normalizeDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^\*+\./, '')
    .replace(/^\.+|\.+$/g, '')
}

function isValidDomain(raw: string): boolean {
  const d = normalizeDomainInput(raw)
  if (d.length < 4 || d.length > 253) return false
  if (!DOMAIN_REGEX.test(d)) return false
  const tld = d.split('.').pop() ?? ''
  return tld.length >= 2 && !/^\d+$/.test(tld)
}

function summarizeDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  if (sorted.length >= 7) return 'Every day'
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Mon–Fri'
  if (sorted.length === 5 && sorted.join(',') === '0,1,2,3,4') return 'Sun–Thu (School nights)'
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Weekends'
  return sorted.map((d) => WEEKDAYS[d]?.short ?? String(d)).join(', ')
}

function isOvernightWindow(startTime: string, endTime: string): boolean {
  const [sh, sm] = startTime.split(':').map(Number)
  const [eh, em] = endTime.split(':').map(Number)
  if (Number.isNaN(sh) || Number.isNaN(eh)) return false
  return sh * 60 + (sm || 0) > eh * 60 + (em || 0)
}

function formatRemainingOverride(overrideUntil: number, nowTs: number): string {
  const remSec = Math.max(0, overrideUntil - nowTs)
  if (remSec <= 0) return ''
  const mins = Math.ceil(remSec / 60)
  if (mins < 60) return `${mins}m left`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m left` : `${h}h left`
}

interface ScheduleModalDraft {
  editingId: string | null
  mac: string
  label: string
  enabled: boolean
  days: number[]
  startTime: string
  endTime: string
}

export const ParentalControlsPanel: React.FC<ParentalControlsPanelProps> = ({
  parental,
  clients,
  routerLocalTime,
  busy,
  notice,
  onSaveConfig,
  onOverrideClient,
  externalModalRequest,
  onClearExternalRequest,
}) => {
  const { config, clientStates } = parental
  const [domainInput, setDomainInput] = useState('')
  const [domainError, setDomainError] = useState<string | null>(null)
  const [modalDraft, setModalDraft] = useState<ScheduleModalDraft | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)

  // Open schedule modal when triggered from a Connected Clients row action
  useEffect(() => {
    if (!externalModalRequest) return
    const upper = externalModalRequest.mac.toUpperCase()
    const existing = config.clientSchedules.find((r) => r.mac.toUpperCase() === upper)
    setModalError(null)
    if (existing) {
      setModalDraft({
        editingId: existing.id,
        mac: existing.mac,
        label: existing.label,
        enabled: existing.enabled,
        days: [...existing.days],
        startTime: existing.startTime,
        endTime: existing.endTime,
      })
    } else {
      setModalDraft({
        editingId: null,
        mac: upper,
        label: externalModalRequest.label
          ? `${externalModalRequest.label} Bedtime`
          : 'Bedtime Schedule',
        enabled: true,
        days: [0, 1, 2, 3, 4],
        startTime: '21:30',
        endTime: '06:30',
      })
    }
    onClearExternalRequest?.()
  }, [externalModalRequest, config.clientSchedules, onClearExternalRequest])

  useEffect(() => {
    if (!modalDraft) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) setModalDraft(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalDraft, busy])

  const clientByMac = useMemo(() => {
    const map = new Map<string, DhcpClient>()
    for (const c of clients) {
      map.set(c.mac.toUpperCase(), c)
    }
    return map
  }, [clients])

  const openNewScheduleModal = () => {
    setModalError(null)
    setModalDraft({
      editingId: null,
      mac: '',
      label: 'Bedtime Schedule',
      enabled: true,
      days: [0, 1, 2, 3, 4],
      startTime: '21:30',
      endTime: '06:30',
    })
  }

  const openEditScheduleModal = (rule: ParentalClientSchedule) => {
    setModalError(null)
    setModalDraft({
      editingId: rule.id,
      mac: rule.mac,
      label: rule.label,
      enabled: rule.enabled,
      days: [...rule.days],
      startTime: rule.startTime,
      endTime: rule.endTime,
    })
  }

  const handleSaveScheduleModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalDraft) return
    const mac = normalizeMacInput(modalDraft.mac)
    if (!MAC_REGEX.test(mac)) {
      setModalError('Enter a valid MAC address (AA:BB:CC:DD:EE:FF) or pick a connected device.')
      return
    }
    if (modalDraft.days.length === 0) {
      setModalError('Select at least one day of the week.')
      return
    }
    if (!modalDraft.startTime || !modalDraft.endTime || modalDraft.startTime === modalDraft.endTime) {
      setModalError('Start time and end time must be different.')
      return
    }

    const label = modalDraft.label.trim() || 'Bedtime Schedule'
    const nextSchedules = modalDraft.editingId
      ? config.clientSchedules.map((r) =>
          r.id === modalDraft.editingId
            ? {
                ...r,
                mac,
                label,
                enabled: modalDraft.enabled,
                days: [...modalDraft.days].sort((a, b) => a - b),
                startTime: modalDraft.startTime,
                endTime: modalDraft.endTime,
              }
            : r
        )
      : [
          ...config.clientSchedules,
          {
            id: `rule-${Date.now().toString(36)}`,
            mac,
            label,
            enabled: modalDraft.enabled,
            days: [...modalDraft.days].sort((a, b) => a - b),
            startTime: modalDraft.startTime,
            endTime: modalDraft.endTime,
            overrideUntil: 0,
          },
        ]

    const ok = await onSaveConfig({ ...config, clientSchedules: nextSchedules })
    if (ok) setModalDraft(null)
  }

  const handleToggleRuleEnabled = async (ruleId: string) => {
    const nextSchedules = config.clientSchedules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r
    )
    await onSaveConfig({ ...config, clientSchedules: nextSchedules })
  }

  const handleDeleteRule = async (ruleId: string) => {
    const nextSchedules = config.clientSchedules.filter((r) => r.id !== ruleId)
    await onSaveConfig({ ...config, clientSchedules: nextSchedules })
  }

  const handleToggleDomainBlocking = async () => {
    await onSaveConfig({
      ...config,
      domainBlockingEnabled: !config.domainBlockingEnabled,
    })
  }

  const handleToggleCategory = async (catId: ParentalCategoryId) => {
    const exists = config.enabledCategories.includes(catId)
    const nextCats = exists
      ? config.enabledCategories.filter((c) => c !== catId)
      : [...config.enabledCategories, catId]
    await onSaveConfig({
      ...config,
      enabledCategories: nextCats,
      domainBlockingEnabled: nextCats.length > 0 ? true : config.domainBlockingEnabled,
    })
  }

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleaned = normalizeDomainInput(domainInput)
    if (!cleaned) return
    if (!isValidDomain(cleaned)) {
      setDomainError('Enter a valid hostname (e.g. tiktok.com or roblox.com) without spaces or paths.')
      return
    }
    if (config.blockedDomains.includes(cleaned)) {
      setDomainError(`${cleaned} is already in the blocklist.`)
      return
    }
    setDomainError(null)
    const nextDomains = [...config.blockedDomains, cleaned].sort()
    const ok = await onSaveConfig({
      ...config,
      blockedDomains: nextDomains,
      domainBlockingEnabled: true,
    })
    if (ok) setDomainInput('')
  }

  const handleRemoveDomain = async (domain: string) => {
    const nextDomains = config.blockedDomains.filter((d) => d !== domain)
    await onSaveConfig({ ...config, blockedDomains: nextDomains })
  }

  const activeBlockedCount = parental.activeBlockedMacs.length
  const clockDisplay = routerLocalTime || parental.localTime || '—'

  return (
    <section className="glass-panel rounded-3xl p-5 sm:p-6">
      {/* Header + Router Clock Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Parental Controls &amp; Domain Blocking
              </h3>
              {activeBlockedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-violet-700 dark:text-violet-300">
                  <Moon className="h-3 w-3" />
                  {activeBlockedCount} in bedtime window
                </span>
              )}
              {parental.source === 'fallback' && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Demo Preview
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Per-MAC bedtime/study WAN schedules (conflict-safe with manual blocks) &amp; global{' '}
              <span className="font-mono-tabular">dnsmasq</span> domain filtering
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900/[0.04] px-3 py-1.5 text-xs text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"
            title="Verify NTP router clock accuracy for recurring bedtime schedules"
          >
            <Clock className="h-3.5 w-3.5 text-violet-500" />
            Router Clock:{' '}
            <strong className="font-mono-tabular text-slate-900 dark:text-white">
              {clockDisplay}
            </strong>
          </span>

          <button
            type="button"
            disabled={busy}
            onClick={openNewScheduleModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-violet-500 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Schedule
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`mt-3.5 flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-medium ${
            notice.tone === 'ok'
              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Main Split Grid: Per-Client Bedtime Schedules + Global Domain Blocklist */}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Per-Client Bedtime / Study Rules */}
        <div className="glass-inset rounded-2xl p-4 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Per-Client Internet Schedules ({config.clientSchedules.length})
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Blocks WAN forwarding during scheduled windows while preserving LAN &amp; manual blocks
              </p>
            </div>
          </div>

          {config.clientSchedules.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/80 px-5 py-9 text-center dark:border-white/10">
              <Moon className="h-7 w-7 text-violet-400" />
              <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                No per-client bedtime schedules configured
              </p>
              <p className="mt-1 max-w-sm text-[11px] text-slate-400">
                Click <strong>Add Schedule</strong> or use a device&apos;s action menu (⋯) above to
                set recurring bedtime or study windows.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {config.clientSchedules.map((rule) => {
                const upper = rule.mac.toUpperCase()
                const matchedClient = clientByMac.get(upper)
                const DeviceIcon = resolveClientIcon({
                  hostname: matchedClient?.hostname || rule.label,
                  alias: matchedClient?.alias,
                  icon: matchedClient?.icon,
                })
                const deviceTitle = matchedClient ? getClientDisplayName(matchedClient) : rule.mac
                const rt = clientStates[upper]
                const isRuleActive = Boolean(rt?.activeRuleIds?.includes(rule.id))
                const isOverrideActive =
                  Boolean(rt?.overrideActive) && (rt?.overrideUntil ?? 0) > parental.serverTimestamp
                const overnight = isOvernightWindow(rule.startTime, rule.endTime)

                return (
                  <div
                    key={rule.id}
                    className={`rounded-2xl border p-3.5 transition-all ${
                      !rule.enabled
                        ? 'border-slate-200/60 bg-white/40 opacity-65 dark:border-white/[0.06] dark:bg-white/[0.02]'
                        : isRuleActive
                          ? 'border-violet-400/50 bg-violet-500/[0.07] dark:border-violet-400/35 dark:bg-violet-500/[0.10]'
                          : 'border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
                          <DeviceIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {rule.label}
                            </span>
                            {isOverrideActive ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <PlayCircle className="h-2.5 w-2.5" />
                                Allowed ({formatRemainingOverride(rt.overrideUntil, parental.serverTimestamp)})
                              </span>
                            ) : isRuleActive ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                <Moon className="h-2.5 w-2.5" />
                                Blocking Now
                              </span>
                            ) : rule.enabled ? (
                              <span className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                                Scheduled
                              </span>
                            ) : (
                              <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                                Disabled
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {deviceTitle}
                            </span>
                            <span className="font-mono-tabular text-[10.5px] text-slate-400">
                              {rule.mac}
                            </span>
                          </div>
                          <div className="font-mono-tabular mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/[0.05] px-2 py-0.5 font-semibold text-slate-700 dark:bg-white/[0.08] dark:text-slate-200">
                              <Clock className="h-3 w-3 text-violet-500" />
                              {rule.startTime} → {rule.endTime}
                              {overnight && (
                                <span className="text-[9.5px] font-normal text-violet-600 dark:text-violet-300">
                                  (overnight)
                                </span>
                              )}
                            </span>
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {summarizeDays(rule.days)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Rule Actions + Quick Override (+30m / +1h) */}
                      <div className="flex flex-wrap items-center gap-1">
                        {rule.enabled &&
                          (isOverrideActive ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onOverrideClient(rule.mac, 0)}
                              title="End temporary allow and resume bedtime schedule"
                              className="inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-500/10 px-2 py-1 text-[10.5px] font-semibold text-violet-700 hover:bg-violet-500/20 disabled:opacity-50 dark:text-violet-300"
                            >
                              <PauseCircle className="h-3 w-3" />
                              Resume
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onOverrideClient(rule.mac, 30)}
                                title="Temporarily allow internet for 30 minutes"
                                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                              >
                                +30m
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onOverrideClient(rule.mac, 60)}
                                title="Temporarily allow internet for 1 hour"
                                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                              >
                                +1h
                              </button>
                            </>
                          ))}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleRuleEnabled(rule.id)}
                          aria-label={rule.enabled ? 'Disable schedule' : 'Enable schedule'}
                          title={rule.enabled ? 'Disable rule' : 'Enable rule'}
                          className={`relative ml-1 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                            rule.enabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                              rule.enabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditScheduleModal(rule)}
                          title="Edit schedule"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-sky-600 dark:hover:bg-white/10 dark:hover:text-sky-400"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteRule(rule.id)}
                          title="Delete schedule"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Global Domain & Category Blocking (dnsmasq) */}
        <div className="glass-inset flex flex-col justify-between rounded-2xl p-4 xl:col-span-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-sky-500" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Domain &amp; Category Blocking
                    </h4>
                    <span className="rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300">
                      Global DNS
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {config.domainBlockingEnabled
                      ? `${parental.effectiveDomainCount} domains active via /tmp/dnsmasq.d`
                      : 'Paused — toggle ON to enforce dnsmasq sinkhole'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={config.domainBlockingEnabled}
                aria-label="Toggle DNS Domain Blocking"
                disabled={busy}
                onClick={() => void handleToggleDomainBlocking()}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                  config.domainBlockingEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                    config.domainBlockingEnabled ? 'translate-x-5.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Quick Category Presets */}
            <div className="mt-3.5">
              <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Category Presets
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PARENTAL_CATEGORY_PRESETS.map((preset) => {
                  const selected = config.enabledCategories.includes(preset.id)
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleCategory(preset.id)}
                      title={`Domains: ${preset.domains.join(', ')}`}
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all disabled:opacity-55 ${
                        selected
                          ? 'border-sky-400/60 bg-sky-500/10 ring-1 ring-sky-500/15 dark:border-sky-400/40 dark:bg-sky-500/15'
                          : 'border-slate-200/80 bg-white/70 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
                          {preset.label}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {preset.domains.length} domains
                        </div>
                      </div>
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-sky-500 bg-sky-500 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Shield className="h-2.5 w-2.5" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Custom Domain Input */}
            <form onSubmit={handleAddDomain} className="mt-4">
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                Custom Domain Blocklist ({config.blockedDomains.length})
              </label>
              <div className="mt-1.5 flex gap-1.5">
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value)
                    if (domainError) setDomainError(null)
                  }}
                  placeholder="e.g. tiktok.com, roblox.com"
                  className="font-mono-tabular w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900/70"
                />
                <button
                  type="submit"
                  disabled={busy || !domainInput.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Block
                </button>
              </div>
              {domainError && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {domainError}
                </p>
              )}
            </form>

            {/* Custom Domain Chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {config.blockedDomains.length === 0 ? (
                <span className="text-[11px] text-slate-400">No custom domains added yet.</span>
              ) : (
                config.blockedDomains.map((dom) => (
                  <span
                    key={dom}
                    className="font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/85 px-2 py-0.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/[0.07] dark:text-slate-200"
                  >
                    {dom}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveDomain(dom)}
                      aria-label={`Remove ${dom}`}
                      className="rounded p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          <p className="mt-4 border-t border-slate-200/70 pt-2.5 text-[10.5px] leading-relaxed text-slate-400 dark:border-white/10">
            Blocks domain &amp; subdomains for all LAN/Wi-Fi clients using router DNS (
            <code className="font-mono-tabular">0.0.0.0</code> /{' '}
            <code className="font-mono-tabular">::</code>). Clients using encrypted DoH/DoT bypass
            router DNS.
          </p>
        </div>
      </div>

      {/* Add / Edit Per-Client Schedule Modal (portaled to document.body to escape .glass-panel backdrop-filter containing block) */}
      {modalDraft &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
            onClick={() => !busy && setModalDraft(null)}
          >
          <form
            onSubmit={handleSaveScheduleModal}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl bg-white/[0.97] p-5 shadow-2xl dark:bg-slate-900/[0.97] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                  <CalendarClock className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {modalDraft.editingId ? 'Edit Parental Schedule' : 'Add Parental Schedule'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recurring internet block window by MAC address
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalDraft(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              {/* Device Picker */}
              {clients.length > 0 && (
                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Pick Connected Device
                  </span>
                  <select
                    value={
                      clients.find((c) => c.mac.toUpperCase() === modalDraft.mac.toUpperCase())
                        ?.mac ?? ''
                    }
                    onChange={(e) => {
                      const chosen = clients.find((c) => c.mac === e.target.value)
                      if (!chosen) return
                      const name = getClientDisplayName(chosen)
                      setModalDraft({
                        ...modalDraft,
                        mac: chosen.mac.toUpperCase(),
                        label:
                          modalDraft.editingId || modalDraft.label !== 'Bedtime Schedule'
                            ? modalDraft.label
                            : `${name} Bedtime`,
                      })
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs text-slate-800 outline-none focus:border-violet-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">— Select device or type MAC below —</option>
                    {clients.map((c) => (
                      <option key={c.mac} value={c.mac}>
                        [{c.active ? 'Online' : 'Idle'}] {getClientDisplayName(c)} — {c.ip} ({c.mac})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    MAC Address
                  </span>
                  <input
                    required
                    value={modalDraft.mac}
                    onChange={(e) => setModalDraft({ ...modalDraft, mac: e.target.value })}
                    placeholder="AA:BB:CC:DD:EE:FF"
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs uppercase outline-none focus:border-violet-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Rule Label
                  </span>
                  <input
                    required
                    maxLength={64}
                    value={modalDraft.label}
                    onChange={(e) => setModalDraft({ ...modalDraft, label: e.target.value })}
                    placeholder="e.g. Kids iPad Bedtime"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-violet-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>
              </div>

              {/* Quick Day Presets + Individual Day Chips */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Active Days
                  </span>
                  <div className="flex items-center gap-1 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() =>
                        setModalDraft({ ...modalDraft, days: [0, 1, 2, 3, 4, 5, 6] })
                      }
                      className="rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 font-medium text-slate-600 hover:bg-violet-500/15 hover:text-violet-700 dark:bg-white/10 dark:text-slate-300"
                    >
                      Every day
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalDraft({ ...modalDraft, days: [1, 2, 3, 4, 5] })}
                      className="rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 font-medium text-slate-600 hover:bg-violet-500/15 hover:text-violet-700 dark:bg-white/10 dark:text-slate-300"
                    >
                      Mon–Fri
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalDraft({ ...modalDraft, days: [0, 6] })}
                      className="rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 font-medium text-slate-600 hover:bg-violet-500/15 hover:text-violet-700 dark:bg-white/10 dark:text-slate-300"
                    >
                      Weekends
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((d) => {
                    const active = modalDraft.days.includes(d.id)
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? modalDraft.days.filter((x) => x !== d.id)
                            : [...modalDraft.days, d.id].sort((a, b) => a - b)
                          setModalDraft({ ...modalDraft, days: next })
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-900/[0.05] text-slate-500 hover:text-slate-800 dark:bg-white/[0.07] dark:text-slate-400'
                        }`}
                      >
                        {d.short}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Start / End Time */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Block Start
                  </span>
                  <input
                    type="time"
                    required
                    value={modalDraft.startTime}
                    onChange={(e) => setModalDraft({ ...modalDraft, startTime: e.target.value })}
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-violet-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Block End (Allow)
                  </span>
                  <input
                    type="time"
                    required
                    value={modalDraft.endTime}
                    onChange={(e) => setModalDraft({ ...modalDraft, endTime: e.target.value })}
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-violet-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                </label>
              </div>

              {isOvernightWindow(modalDraft.startTime, modalDraft.endTime) && (
                <div className="flex items-center gap-2 rounded-xl bg-violet-500/10 px-3 py-2 text-[11px] text-violet-700 dark:text-violet-300">
                  <Moon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Overnight schedule: starts at <strong>{modalDraft.startTime}</strong> on
                    selected days and lifts at <strong>{modalDraft.endTime}</strong> the next
                    morning.
                  </span>
                </div>
              )}

              {modalError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setModalDraft(null)}
                className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-violet-500 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {busy ? 'Saving...' : modalDraft.editingId ? 'Update Schedule' : 'Save Schedule'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </section>
  )
}
