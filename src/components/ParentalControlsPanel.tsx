import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderPlus,
  Globe,
  Moon,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import type {
  BuiltinParentalCategoryId,
  DhcpClient,
  ParentalCategoryId,
  ParentalClientSchedule,
  ParentalConfig,
  ParentalCustomCategory,
  ParentalResponse,
} from '../types/dashboard'
import { PARENTAL_CATEGORY_PRESETS } from '../services/mockData'
import { getClientDisplayName, resolveClientIcon } from '../utils/deviceIcons'

interface ParentalControlsPanelProps {
  parental: ParentalResponse
  clients: DhcpClient[]
  routerLocalTime?: string
  searchQuery?: string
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
  if (sorted.length === 5 && sorted.join(',') === '0,1,2,3,4') return 'Sun–Thu'
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Weekends'
  return sorted.map((d) => WEEKDAYS[d]?.short ?? String(d)).join(', ')
}

const SCHEDULES_PER_PAGE = 5

interface CategoryModalDraft {
  mode: 'builtin' | 'custom-edit' | 'custom-new'
  id: string
  label: string
  description?: string
  domains: string[]
  defaultDomains?: string[]
  domainInput: string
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
  searchQuery = '',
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
  const [schedulePage, setSchedulePage] = useState(1)
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'blocking' | 'enabled' | 'off'>('all')
  const [categoryModal, setCategoryModal] = useState<CategoryModalDraft | null>(null)
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null)

  const clientByMac = useMemo(() => {
    const map = new Map<string, DhcpClient>()
    for (const c of clients) {
      map.set(c.mac.toUpperCase(), c)
    }
    return map
  }, [clients])

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return config.clientSchedules.filter((rule) => {
      const upper = rule.mac.toUpperCase()
      const rt = clientStates[upper]
      const isRuleActive = Boolean(rt?.activeRuleIds?.includes(rule.id))
      if (scheduleFilter === 'blocking' && !isRuleActive) return false
      if (scheduleFilter === 'enabled' && !rule.enabled) return false
      if (scheduleFilter === 'off' && rule.enabled) return false
      if (!q) return true
      const matched = clientByMac.get(upper)
      const devName = matched ? getClientDisplayName(matched).toLowerCase() : ''
      return (
        rule.label.toLowerCase().includes(q) ||
        rule.mac.toLowerCase().includes(q) ||
        devName.includes(q) ||
        rule.startTime.includes(q) ||
        rule.endTime.includes(q)
      )
    })
  }, [config.clientSchedules, clientStates, scheduleFilter, searchQuery, clientByMac])

  const totalSchedulePages = Math.max(
    1,
    Math.ceil(filteredSchedules.length / SCHEDULES_PER_PAGE)
  )

  useEffect(() => {
    if (schedulePage > totalSchedulePages) {
      setSchedulePage(totalSchedulePages)
    }
  }, [schedulePage, totalSchedulePages])

  const paginatedSchedules = useMemo(() => {
    const start = (schedulePage - 1) * SCHEDULES_PER_PAGE
    return filteredSchedules.slice(start, start + SCHEDULES_PER_PAGE)
  }, [filteredSchedules, schedulePage])

  const hiddenBuiltinSet = useMemo(
    () => new Set<string>(config.hiddenCategories ?? []),
    [config.hiddenCategories]
  )

  const resolvedCategories = useMemo(() => {
    const builtins = PARENTAL_CATEGORY_PRESETS.filter((p) => !hiddenBuiltinSet.has(p.id)).map(
      (preset) => {
        const override = config.categoryOverrides?.[preset.id]
        const domains = Array.isArray(override) ? override : preset.domains
        const isCustomized =
          Array.isArray(override) &&
          (override.length !== preset.domains.length ||
            override.some((d, i) => d !== [...preset.domains].sort()[i]))
        return {
          id: preset.id,
          label: preset.label,
          description: preset.description,
          domains,
          defaultDomains: preset.domains,
          isBuiltin: true,
          isCustomized,
        }
      }
    )
    const customs = (config.customCategories ?? []).map((cat) => ({
      id: cat.id,
      label: cat.label,
      description: 'Custom domain group',
      domains: cat.domains,
      defaultDomains: undefined as string[] | undefined,
      isBuiltin: false,
      isCustomized: false,
    }))
    return [...builtins, ...customs]
  }, [config.categoryOverrides, config.customCategories, hiddenBuiltinSet])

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
    if (!modalDraft && !categoryModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (categoryModal) setCategoryModal(null)
        else if (modalDraft) setModalDraft(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalDraft, categoryModal, busy])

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
    if (ok) {
      if (!modalDraft.editingId) {
        setSchedulePage(Math.max(1, Math.ceil(nextSchedules.length / SCHEDULES_PER_PAGE)))
      }
      setModalDraft(null)
    }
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
    const tokens = domainInput
      .split(/[\s,;]+/)
      .map((t) => normalizeDomainInput(t))
      .filter(Boolean)
    if (tokens.length === 0) return

    const invalid = tokens.filter((t) => !isValidDomain(t))
    if (invalid.length > 0) {
      setDomainError(
        `Invalid domain(s): ${invalid.slice(0, 3).join(', ')}. Use hostnames separated by commas (e.g. tiktok.com, roblox.com).`
      )
      return
    }

    const uniqueNew = Array.from(new Set(tokens)).filter(
      (d) => !config.blockedDomains.includes(d)
    )
    if (uniqueNew.length === 0) {
      setDomainError(
        tokens.length === 1
          ? `${tokens[0]} is already in the blocklist.`
          : 'All entered domains are already in the blocklist.'
      )
      return
    }

    const nextDomains = [...config.blockedDomains, ...uniqueNew].sort()
    if (nextDomains.length > 200) {
      setDomainError('Custom domain blocklist is limited to 200 entries.')
      return
    }

    setDomainError(null)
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

  const openEditCategoryModal = (cat: (typeof resolvedCategories)[number]) => {
    setCategoryModalError(null)
    setCategoryModal({
      mode: cat.isBuiltin ? 'builtin' : 'custom-edit',
      id: cat.id,
      label: cat.label,
      description: cat.description,
      domains: [...cat.domains],
      defaultDomains: cat.defaultDomains,
      domainInput: '',
    })
  }

  const openNewCategoryModal = () => {
    setCategoryModalError(null)
    setCategoryModal({
      mode: 'custom-new',
      id: '',
      label: '',
      description: 'Custom domain group',
      domains: [],
      domainInput: '',
    })
  }

  const handleAddCategoryModalDomains = () => {
    if (!categoryModal) return
    const tokens = categoryModal.domainInput
      .split(/[\s,;]+/)
      .map((t) => normalizeDomainInput(t))
      .filter(Boolean)
    if (tokens.length === 0) return

    const invalid = tokens.filter((t) => !isValidDomain(t))
    if (invalid.length > 0) {
      setCategoryModalError(`Invalid domain(s): ${invalid.slice(0, 3).join(', ')}`)
      return
    }
    const merged = Array.from(new Set([...categoryModal.domains, ...tokens])).sort()
    if (merged.length > 80) {
      setCategoryModalError('Each category is limited to 80 domains.')
      return
    }
    setCategoryModalError(null)
    setCategoryModal({ ...categoryModal, domains: merged, domainInput: '' })
  }

  const handleSaveCategoryModal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!categoryModal) return

    // Include any pending text typed into the domain input box
    let finalDomains = [...categoryModal.domains]
    if (categoryModal.domainInput.trim()) {
      const tokens = categoryModal.domainInput
        .split(/[\s,;]+/)
        .map((t) => normalizeDomainInput(t))
        .filter(Boolean)
      const invalid = tokens.filter((t) => !isValidDomain(t))
      if (invalid.length > 0) {
        setCategoryModalError(`Invalid domain(s): ${invalid.slice(0, 3).join(', ')}`)
        return
      }
      finalDomains = Array.from(new Set([...finalDomains, ...tokens])).sort()
    }
    if (finalDomains.length === 0) {
      setCategoryModalError('Add at least one valid domain to this category.')
      return
    }
    if (finalDomains.length > 80) {
      setCategoryModalError('Each category is limited to 80 domains.')
      return
    }

    if (categoryModal.mode === 'builtin') {
      const defaultSorted = [...(categoryModal.defaultDomains ?? [])].sort()
      const matchesDefault =
        finalDomains.length === defaultSorted.length &&
        finalDomains.every((d, i) => d === defaultSorted[i])
      const nextOverrides = { ...(config.categoryOverrides ?? {}) }
      if (matchesDefault) {
        delete nextOverrides[categoryModal.id]
      } else {
        nextOverrides[categoryModal.id] = finalDomains
      }
      const ok = await onSaveConfig({
        ...config,
        categoryOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      })
      if (ok) setCategoryModal(null)
      return
    }

    const label = categoryModal.label.trim()
    if (!label) {
      setCategoryModalError('Enter a name for this custom category.')
      return
    }

    const existingCustoms = config.customCategories ?? []
    let nextCustoms: ParentalCustomCategory[]
    let nextEnabled = [...config.enabledCategories]
    if (categoryModal.mode === 'custom-edit') {
      nextCustoms = existingCustoms.map((c) =>
        c.id === categoryModal.id ? { ...c, label, domains: finalDomains } : c
      )
    } else {
      if (existingCustoms.length >= 16) {
        setCategoryModalError('Custom categories are limited to 16 groups.')
        return
      }
      const slug = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20)
      const newId = `custom_${slug || 'group'}_${Date.now().toString(36).slice(-4)}`
      nextCustoms = [...existingCustoms, { id: newId, label, domains: finalDomains }]
      if (!nextEnabled.includes(newId)) nextEnabled.push(newId)
    }

    const ok = await onSaveConfig({
      ...config,
      customCategories: nextCustoms,
      enabledCategories: nextEnabled,
      domainBlockingEnabled:
        categoryModal.mode === 'custom-new' ? true : config.domainBlockingEnabled,
    })
    if (ok) setCategoryModal(null)
  }

  const handleResetBuiltinCategory = async () => {
    if (!categoryModal || categoryModal.mode !== 'builtin') return
    const nextOverrides = { ...(config.categoryOverrides ?? {}) }
    delete nextOverrides[categoryModal.id]
    const ok = await onSaveConfig({
      ...config,
      categoryOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
    })
    if (ok) setCategoryModal(null)
  }

  const handleDeleteCategoryPreset = async () => {
    if (!categoryModal || categoryModal.mode === 'custom-new') return
    if (categoryModal.mode === 'builtin') {
      const id = categoryModal.id as BuiltinParentalCategoryId
      const nextHidden = Array.from(new Set([...(config.hiddenCategories ?? []), id]))
      const nextEnabled = config.enabledCategories.filter((c) => c !== id)
      const nextOverrides = { ...(config.categoryOverrides ?? {}) }
      delete nextOverrides[id]
      const ok = await onSaveConfig({
        ...config,
        hiddenCategories: nextHidden,
        enabledCategories: nextEnabled,
        categoryOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      })
      if (ok) setCategoryModal(null)
      return
    }
    const nextCustoms = (config.customCategories ?? []).filter((c) => c.id !== categoryModal.id)
    const nextEnabled = config.enabledCategories.filter((id) => id !== categoryModal.id)
    const ok = await onSaveConfig({
      ...config,
      customCategories: nextCustoms.length > 0 ? nextCustoms : undefined,
      enabledCategories: nextEnabled,
    })
    if (ok) setCategoryModal(null)
  }

  const handleRestoreHiddenPresets = async () => {
    await onSaveConfig({
      ...config,
      hiddenCategories: undefined,
    })
  }

  const activeBlockedCount = parental.activeBlockedMacs.length
  const enabledScheduleCount = config.clientSchedules.filter((r) => r.enabled).length
  const activeOverrideCount = Object.values(clientStates).filter(
    (st) => st.overrideActive && st.overrideUntil > parental.serverTimestamp
  ).length
  const clockDisplay = routerLocalTime || parental.localTime || '—'

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active Bedtime
            </span>
            <Moon
              className={`h-4 w-4 ${
                activeBlockedCount > 0 ? 'text-violet-500' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {activeBlockedCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeBlockedCount === 1 ? 'device blocked' : 'devices blocked'}
            </span>
          </div>
          <p className="mt-1 truncate text-[10.5px] text-slate-400">
            {activeOverrideCount > 0
              ? `${activeOverrideCount} on temporary allow`
              : 'Conflict-safe WAN schedule'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Device Schedules
            </span>
            <CalendarClock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {enabledScheduleCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              / {config.clientSchedules.length} enabled
            </span>
          </div>
          <p className="mt-1 truncate text-[10.5px] text-slate-400">
            Per-MAC bedtime &amp; study rules
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              DNS Domain Filter
            </span>
            <Globe
              className={`h-4 w-4 ${
                config.domainBlockingEnabled ? 'text-emerald-500' : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {config.domainBlockingEnabled ? parental.effectiveDomainCount : 0}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                config.domainBlockingEnabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {config.domainBlockingEnabled ? 'domains active' : 'paused'}
            </span>
          </div>
          <p className="mt-1 truncate text-[10.5px] text-slate-400">
            {config.enabledCategories.length} preset{config.enabledCategories.length === 1 ? '' : 's'} ·{' '}
            {config.blockedDomains.length} custom
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Router Clock
            </span>
            <Clock className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular truncate text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              {clockDisplay.split(' ')[1] || clockDisplay}
            </span>
          </div>
          <p className="font-mono-tabular mt-1 truncate text-[10.5px] text-slate-400">
            {clockDisplay.includes(' ') ? clockDisplay.split(' ')[0] : 'NTP schedule clock'}
            {parental.source === 'fallback' ? ' · Demo' : ''}
          </p>
        </div>
      </section>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-medium ${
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

      {/* Separate Top-Level Cards: Parental Schedules (Left) & Domain Blocking (Right) */}
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
        {/* Card 1: Per-Client Parental Schedules */}
        <section className="glass-panel flex flex-col rounded-3xl p-5 sm:p-6 xl:col-span-7 xl:h-[600px]">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/12 text-violet-600 dark:text-violet-400">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Per-Client Internet Schedules
                    </h3>
                    {activeBlockedCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                        <Moon className="h-2.5 w-2.5" />
                        {activeBlockedCount} blocking
                      </span>
                    )}
                    {parental.source === 'fallback' && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        Demo Preview
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Blocks internet during bedtime while preserving LAN
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={openNewScheduleModal}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-violet-500 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Schedule
              </button>
            </div>

            {/* Compact Filter Pills + Page Indicator */}
            {config.clientSchedules.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.04] p-1 dark:bg-white/[0.05]">
                  {(
                    [
                      { id: 'all', label: `All (${config.clientSchedules.length})` },
                      { id: 'blocking', label: `Blocking (${activeBlockedCount})` },
                      { id: 'enabled', label: `Enabled (${enabledScheduleCount})` },
                      {
                        id: 'off',
                        label: `Off (${config.clientSchedules.length - enabledScheduleCount})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setScheduleFilter(tab.id)
                        setSchedulePage(1)
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        scheduleFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {filteredSchedules.length > SCHEDULES_PER_PAGE && (
                  <span className="font-mono-tabular rounded-lg bg-slate-900/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                    Page {schedulePage}/{totalSchedulePages}
                  </span>
                )}
              </div>
            )}

            <div className="mt-3.5 min-h-0 flex-1 overflow-y-auto pr-0.5">
            {filteredSchedules.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/80 px-5 py-10 text-center dark:border-white/10">
                <Moon className="h-7 w-7 text-violet-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {config.clientSchedules.length === 0
                    ? 'No per-client bedtime schedules configured'
                    : 'No schedules match the current filter'}
                </p>
                <p className="mt-1 max-w-sm text-[11px] text-slate-400">
                  {config.clientSchedules.length === 0
                    ? 'Click Add Schedule above or pick Set Bedtime Schedule from any client in Network & Clients.'
                    : 'Try switching the filter tab or clearing your search query.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {paginatedSchedules.map((rule) => {
                  const upper = rule.mac.toUpperCase()
                  const matchedClient = clientByMac.get(upper)
                  const DeviceIcon = resolveClientIcon({
                    hostname: matchedClient?.hostname || rule.label,
                    alias: matchedClient?.alias,
                    icon: matchedClient?.icon,
                  })
                  const matchedName = matchedClient ? getClientDisplayName(matchedClient) : null
                  const hasDistinctName = Boolean(matchedName && matchedName.toUpperCase() !== upper)
                  const rt = clientStates[upper]
                  const isRuleActive = Boolean(rt?.activeRuleIds?.includes(rule.id))
                  const isOverrideActive =
                    Boolean(rt?.overrideActive) && (rt?.overrideUntil ?? 0) > parental.serverTimestamp
                  const overnight = isOvernightWindow(rule.startTime, rule.endTime)

                  return (
                    <div
                      key={rule.id}
                      className={`rounded-2xl border px-3 py-2.5 transition-all ${
                        !rule.enabled
                          ? 'border-slate-200/60 bg-white/40 opacity-65 dark:border-white/[0.06] dark:bg-white/[0.02]'
                          : isRuleActive
                            ? 'border-violet-400/50 bg-violet-500/[0.07] dark:border-violet-400/35 dark:bg-violet-500/[0.10]'
                            : 'border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-white/[0.04]'
                      }`}
                    >
                      {/* Row 1: Identity & Status on left, consistent Switch + Edit + Delete pinned top-right */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
                            <DeviceIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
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
                                Blocking
                              </span>
                            ) : rule.enabled ? (
                              <span className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                                Scheduled
                              </span>
                            ) : (
                              <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-400">
                                Off
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleRuleEnabled(rule.id)}
                            aria-label={rule.enabled ? 'Disable schedule' : 'Enable schedule'}
                            title={rule.enabled ? 'Disable rule' : 'Enable rule'}
                            className={`relative mr-1 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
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

                      {/* Row 2: Compact device/time/days metadata on left, quick override pills cleanly aligned on right */}
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 pl-9.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {hasDistinctName ? (
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {matchedName}
                              </span>
                              <span className="font-mono-tabular text-[10px] text-slate-400">
                                {rule.mac}
                              </span>
                            </span>
                          ) : (
                            <span className="font-mono-tabular text-[10.5px] font-medium text-slate-600 dark:text-slate-300">
                              {rule.mac}
                            </span>
                          )}

                          <span className="text-slate-300 dark:text-slate-600">·</span>

                          <span
                            className="font-mono-tabular inline-flex items-center gap-1 rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 dark:bg-white/[0.08] dark:text-slate-200"
                            title={overnight ? 'Overnight schedule (crosses midnight)' : 'Same-day schedule'}
                          >
                            {overnight ? (
                              <Moon className="h-2.5 w-2.5 text-violet-500" />
                            ) : (
                              <Clock className="h-2.5 w-2.5 text-violet-500" />
                            )}
                            {rule.startTime}–{rule.endTime}
                          </span>

                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            {summarizeDays(rule.days)}
                          </span>
                        </div>

                        {rule.enabled && (
                          <div className="flex shrink-0 items-center gap-1">
                            {isOverrideActive ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onOverrideClient(rule.mac, 0)}
                                title="End temporary allow and resume bedtime schedule"
                                className="inline-flex items-center gap-1 rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 hover:bg-violet-500/20 disabled:opacity-50 dark:text-violet-300"
                              >
                                <PauseCircle className="h-2.5 w-2.5" />
                                Resume
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void onOverrideClient(rule.mac, 30)}
                                  title="Temporarily allow internet for 30 minutes"
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                                    isRuleActive
                                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'border-slate-200/90 bg-white/80 text-slate-600 hover:border-emerald-400/50 hover:text-emerald-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300'
                                  }`}
                                >
                                  +30m
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void onOverrideClient(rule.mac, 60)}
                                  title="Temporarily allow internet for 1 hour"
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                                    isRuleActive
                                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'border-slate-200/90 bg-white/80 text-slate-600 hover:border-emerald-400/50 hover:text-emerald-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300'
                                  }`}
                                >
                                  +1h
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            </div>
          </div>

          {/* Pagination Footer (5 per page) */}
          {filteredSchedules.length > SCHEDULES_PER_PAGE && (
            <div className="mt-3.5 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-[11px] dark:border-white/10">
              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                Showing {(schedulePage - 1) * SCHEDULES_PER_PAGE + 1}–
                {Math.min(schedulePage * SCHEDULES_PER_PAGE, filteredSchedules.length)} of{' '}
                {filteredSchedules.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={schedulePage <= 1}
                  onClick={() => setSchedulePage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="font-mono-tabular px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {schedulePage} / {totalSchedulePages}
                </span>
                <button
                  type="button"
                  disabled={schedulePage >= totalSchedulePages}
                  onClick={() => setSchedulePage((p) => Math.min(totalSchedulePages, p + 1))}
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200/80 bg-white/80 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Card 2: Global Domain Blocking (dnsmasq) */}
        <section className="glass-panel flex flex-col rounded-3xl p-5 sm:p-6 xl:col-span-5 xl:h-[600px]">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Domain Blocking
                    </h3>
                    <span className="rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                      Global DNS
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                className={`relative mt-1 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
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

            {/* Quick Category Presets (Inspectable & Customizable) */}
            <div className="mt-4 shrink-0">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Category Presets ({resolvedCategories.length})
                </span>
                <div className="flex items-center gap-1.5">
                  {hiddenBuiltinSet.size > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestoreHiddenPresets()}
                      title="Restore deleted built-in presets"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900/[0.05] px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-900/10 disabled:opacity-50 dark:bg-white/[0.07] dark:text-slate-300"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore ({hiddenBuiltinSet.size})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openNewCategoryModal}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-50 dark:text-sky-300"
                  >
                    <FolderPlus className="h-3 w-3" />
                    Add New Preset
                  </button>
                </div>
              </div>
              {resolvedCategories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200/80 px-3 py-3 text-center text-[11px] text-slate-400 dark:border-white/10">
                  No category presets. Click <strong>Add New Preset</strong> or{' '}
                  <strong>Restore</strong> defaults.
                </div>
              ) : (
                <div className="grid max-h-[168px] grid-cols-1 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                {resolvedCategories.map((preset) => {
                  const selected = config.enabledCategories.includes(preset.id)
                  return (
                    <div
                      key={preset.id}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 transition-all ${
                        selected
                          ? 'border-sky-400/60 bg-sky-500/10 ring-1 ring-sky-500/15 dark:border-sky-400/40 dark:bg-sky-500/15'
                          : 'border-slate-200/80 bg-white/70 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleCategory(preset.id)}
                        title={`Click to ${selected ? 'disable' : 'enable'} · Domains: ${preset.domains.join(', ')}`}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-55"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-sky-500 bg-sky-500 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {selected && <Shield className="h-2.5 w-2.5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
                              {preset.label}
                            </span>
                            {!preset.isBuiltin && (
                              <span className="shrink-0 rounded bg-indigo-500/15 px-1 py-0.2 text-[9px] font-semibold text-indigo-700 dark:text-indigo-300">
                                Custom
                              </span>
                            )}
                            {preset.isCustomized && (
                              <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.2 text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                                Edited
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {preset.domains.length} domain{preset.domains.length === 1 ? '' : 's'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditCategoryModal(preset)}
                        title={`Inspect or customize domains in ${preset.label}`}
                        aria-label={`Customize ${preset.label}`}
                        className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-900/5 hover:text-sky-600 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-sky-400"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
                </div>
              )}
            </div>

            {/* Custom Domain Blocklist (fills remaining height & scrolls internally) */}
            <div className="mt-4 flex min-h-0 flex-1 flex-col">
              <form onSubmit={handleAddDomain} className="shrink-0">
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

              {/* Scrollable Custom Domain Chips */}
              <div className="mt-2.5 min-h-[96px] flex-1 overflow-y-auto rounded-2xl border border-slate-200/70 bg-slate-50/55 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                {config.blockedDomains.length === 0 ? (
                  <div className="flex h-full items-center justify-center py-4 text-[11px] text-slate-400">
                    No custom domains added yet. Separate multiple domains with commas.
                  </div>
                ) : (
                  <div className="flex flex-wrap content-start gap-1.5">
                    {config.blockedDomains.map((dom) => (
                      <span
                        key={dom}
                        className="font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/90 px-2 py-0.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/[0.08] dark:text-slate-200"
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
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="mt-3 shrink-0 border-t border-slate-200/70 pt-2.5 text-[10.5px] leading-relaxed text-slate-400 dark:border-white/10">
            Blocks domain &amp; subdomains for all LAN/Wi-Fi clients using router DNS (
            <code className="font-mono-tabular">0.0.0.0</code> /{' '}
            <code className="font-mono-tabular">::</code>). Clients using encrypted DoH/DoT bypass
            router DNS.
          </p>
        </section>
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

      {/* Inspect / Customize Category Preset Modal */}
      {categoryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
            onClick={() => !busy && setCategoryModal(null)}
          >
            <form
              onSubmit={handleSaveCategoryModal}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel-strong w-full max-w-md rounded-3xl bg-white/[0.97] p-5 shadow-2xl dark:bg-slate-900/[0.97] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                    <SlidersHorizontal className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {categoryModal.mode === 'custom-new'
                        ? 'New Custom Category Preset'
                        : categoryModal.mode === 'builtin'
                          ? `Customize: ${categoryModal.label}`
                          : `Edit Category: ${categoryModal.label}`}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {categoryModal.mode === 'builtin'
                        ? 'Edit domains for this built-in preset or reset back to defaults'
                        : 'Group related domains under a reusable toggleable preset'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCategoryModal(null)}
                  className="rounded-xl p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-600 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3.5 text-xs">
                {categoryModal.mode !== 'builtin' && (
                  <label className="block">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Category Name
                    </span>
                    <input
                      required
                      maxLength={40}
                      value={categoryModal.label}
                      onChange={(e) =>
                        setCategoryModal({ ...categoryModal, label: e.target.value })
                      }
                      placeholder="e.g. Social Media, Kids Games, Work Focus"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                    />
                  </label>
                )}

                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300">
                    Add Domains (comma or space separated)
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      type="text"
                      value={categoryModal.domainInput}
                      onChange={(e) => {
                        setCategoryModal({ ...categoryModal, domainInput: e.target.value })
                        if (categoryModalError) setCategoryModalError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddCategoryModalDomains()
                        }
                      }}
                      placeholder="e.g. instagram.com, threads.net"
                      className="font-mono-tabular w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                    />
                    <button
                      type="button"
                      disabled={busy || !categoryModal.domainInput.trim()}
                      onClick={handleAddCategoryModalDomains}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Included Domains ({categoryModal.domains.length}/80)
                    </span>
                    {categoryModal.mode === 'builtin' && categoryModal.defaultDomains && (
                      <span className="text-[10.5px] text-slate-400">
                        Default: {categoryModal.defaultDomains.length} domains
                      </span>
                    )}
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                    {categoryModal.domains.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-slate-400">
                        No domains added yet. Type a hostname above and click Add.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {categoryModal.domains.map((dom) => (
                          <span
                            key={dom}
                            className="font-mono-tabular inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/[0.08] dark:text-slate-200"
                          >
                            {dom}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setCategoryModal({
                                  ...categoryModal,
                                  domains: categoryModal.domains.filter((d) => d !== dom),
                                })
                              }
                              aria-label={`Remove ${dom}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {categoryModalError && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{categoryModalError}</span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryModal.mode !== 'custom-new' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteCategoryPreset()}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Preset
                    </button>
                  )}
                  {categoryModal.mode === 'builtin' &&
                    Boolean(config.categoryOverrides?.[categoryModal.id]) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResetBuiltinCategory()}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                    )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setCategoryModal(null)}
                    className="rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busy ? 'Saving...' : 'Save Preset'}
                  </button>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  )
}
