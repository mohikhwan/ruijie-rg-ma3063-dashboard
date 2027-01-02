import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Clock,
  Dices,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  Info,
  Loader2,
  Lock,
  LockOpen,
  Network,
  Pencil,
  Plus,
  QrCode,
  Radar,
  Radio,
  RotateCcw,
  ShieldCheck,
  Signal,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import type {
  DashboardSettings,
  SaveWifiRadioPayload,
  WifiBand,
  WifiChannelWidth,
  WifiEncryption,
  WifiMode,
  WifiOverviewResponse,
  WifiQrTarget,
  WifiRadioInfo,
  WifiSsidInfo,
  WifiTxPowerPreset,
  WifiVlanMode,
} from '../types/dashboard'
import {
  confirmWifiChange,
  deleteWifiNetwork,
  fetchWifiOverview,
  revealWifiKey,
  saveWifiNetwork,
  saveWifiRadio,
  saveWifiSsid,
  setGuestWifi,
} from '../services/api'
import { formatWifiEncryptionLabel } from '../utils/wifiQr'
import { WifiChannelAnalyzer } from './WifiChannelAnalyzer'
import { WifiQrModal } from './WifiQrModal'

const POLL_MS = 10000
const POLL_PENDING_MS = 2000

const TX_OPTIONS: { id: WifiTxPowerPreset; label: string; hint: string }[] = [
  { id: 'low', label: 'Low', hint: 'Health mode, shortest range' },
  { id: 'medium', label: 'Medium', hint: 'Balanced coverage' },
  { id: 'high', label: 'High', hint: 'Full coverage' },
]

const SECURITY_OPTIONS: { value: WifiEncryption; label: string }[] = [
  { value: 'none', label: 'None (Open — No Password)' },
  { value: 'psk2', label: 'WPA2-PSK' },
  { value: 'sae-mixed', label: 'WPA2 / WPA3' },
  { value: 'psk-mixed', label: 'WPA / WPA2' },
  { value: 'sae', label: 'WPA3-SAE' },
]

const DURATIONS = [
  { hours: 0, label: 'Always on' },
  { hours: 2, label: '2 hours' },
  { hours: 4, label: '4 hours' },
  { hours: 8, label: '8 hours' },
  { hours: 24, label: '24 hours' },
]

const SPEED_CAPS = [
  { kbps: 0, label: 'No limit' },
  { kbps: 2000, label: '2 Mbps' },
  { kbps: 5000, label: '5 Mbps' },
  { kbps: 10000, label: '10 Mbps' },
  { kbps: 20000, label: '20 Mbps' },
  { kbps: 50000, label: '50 Mbps' },
]

const MODE_LABELS: Record<string, string> = {
  'b/g/n/ax': 'B/G/N/AX (all devices)',
  'b/g/n': 'B/G/N',
  'b/g': 'B/G',
  'n/ax': 'N + AX only',
  g: 'G only',
  b: 'B only',
  n: 'N only',
  'a/n/ac/ax': 'A/N/AC/AX (all devices)',
  'a/n/ac': 'A/N/AC',
  'a/n': 'A/N',
  'ac/ax': 'AC + AX only',
  ac: 'AC only',
}

const FIELD =
  'w-full rounded-xl border border-slate-200/90 bg-white/85 px-3 py-2 text-sm text-slate-800 outline-none transition-colors focus:border-sky-400 disabled:cursor-not-allowed disabled:bg-slate-100/80 disabled:text-slate-500 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-100 dark:disabled:bg-white/[0.03] dark:disabled:text-slate-400'
const SELECT = `${FIELD} appearance-none bg-no-repeat pr-9`
const SELECT_ARROW: React.CSSProperties = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundPosition: 'right 0.75rem center',
}
const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:border-sky-400/40 dark:hover:text-sky-300'
const DANGER =
  'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/12 disabled:opacity-50 dark:text-rose-300'

function bandLabel(band: string): string {
  return band === '5G' ? '5 GHz' : '2.4 GHz'
}

function modeLabel(mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

function formatSpeedCap(kbps?: number): string | null {
  if (!kbps || kbps <= 0) return null
  if (kbps >= 1000 && kbps % 1000 === 0) return `${kbps / 1000} Mbps`
  return `${kbps} Kbps`
}

function ssidError(ssid: string): string | null {
  const bytes = new TextEncoder().encode(ssid).length
  if (bytes < 1) return 'Enter a network name.'
  if (bytes > 32) return `Network name is too long (${bytes} of 32 bytes).`
  if (/[\x00-\x1f\x7f]/.test(ssid)) return 'Network name cannot contain control characters.'
  if (ssid.trim() !== ssid) return 'Network name cannot start or end with a space.'
  return null
}

function passwordError(key: string, required: boolean, encryption?: WifiEncryption): string | null {
  if (!key) return required ? 'Enter a password.' : null
  if (encryption !== 'sae' && /^[0-9a-fA-F]{64}$/.test(key)) return null
  if (key.length < 8 || key.length > 63) return 'Password must be 8 to 63 characters.'
  if (!/^[\x20-\x7e]+$/.test(key)) return 'Use letters, numbers and common symbols only.'
  return null
}

function passwordStrength(key: string): { label: string; bars: number; tone: string } {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((re) => re.test(key)).length
  if (key.length >= 16 || (key.length >= 12 && kinds >= 3)) return { label: 'Strong', bars: 3, tone: 'bg-emerald-500' }
  if (key.length >= 10 && kinds >= 2) return { label: 'Fair', bars: 2, tone: 'bg-amber-500' }
  return { label: 'Weak', bars: 1, tone: 'bg-rose-500' }
}

function generateWifiPassword(length = 16): string {
  const groups = [
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'abcdefghijkmnopqrstuvwxyz',
    '23456789',
    '!@#$%&*-_',
  ]
  const all = groups.join('')
  const randInt = (max: number): number => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1)
      const limit = Math.floor(0x100000000 / max) * max
      let n = 0
      do {
        crypto.getRandomValues(buf)
        n = buf[0]
      } while (n >= limit)
      return n % max
    }
    return Math.floor(Math.random() * max)
  }
  const chars: string[] = groups.map((g) => g[randInt(g.length)])
  while (chars.length < length) {
    chars.push(all[randInt(all.length)])
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

const Field: React.FC<{ label: string; error?: string | null; hint?: string; children: React.ReactNode }> = ({
  label,
  error,
  hint,
  children,
}) => (
  <label className="block">
    <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
    {children}
    {(error || hint) && (
      <span className={`mt-1 block text-xs ${error ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
        {error || hint}
      </span>
    )}
  </label>
)

const Toggle: React.FC<{
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}> = ({ label, hint, checked, onChange, disabled }) => (
  <div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 py-1 text-left text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-200"
    >
      <span>{label}</span>
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-sky-600' : 'bg-slate-300 dark:bg-white/20'}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all ${checked ? 'left-5' : 'left-1'}`} />
      </span>
    </button>
    {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
  </div>
)

interface Credentials {
  ssid: string
  encryption: WifiEncryption
  key: string
  hidden: boolean
}

/** Name, security (including None/Open) and password fields shared across all network forms */
const CredentialFields: React.FC<{
  value: Credentials
  onChange: (next: Credentials) => void
  current: WifiEncryption
  hasPassword: boolean
  onReveal: () => Promise<string | null>
}> = ({ value, onChange, current, hasPassword, onReveal }) => {
  const [show, setShow] = useState(false)
  const [revealing, setRevealing] = useState(false)
  const secured = value.encryption !== 'none'
  const options = [...SECURITY_OPTIONS]
  if (current && !options.some((o) => o.value === current)) {
    options.unshift({ value: current, label: formatWifiEncryptionLabel(current) })
  }
  const strength = value.key ? passwordStrength(value.key) : null

  const securityHint =
    value.encryption === 'none'
      ? 'Open network without a password. Anyone in range can connect.'
      : value.encryption === 'sae-mixed'
        ? 'Some older devices and cameras cannot join WPA2 / WPA3 networks.'
        : value.encryption === 'sae'
          ? 'WPA3-SAE only. Older WPA2-only devices cannot connect.'
          : undefined

  const toggleShow = async () => {
    if (!show && !value.key && hasPassword) {
      setRevealing(true)
      const key = await onReveal()
      setRevealing(false)
      if (key === null) return
      onChange({ ...value, key })
    }
    setShow((v) => !v)
  }

  const handleGenerate = () => {
    onChange({ ...value, key: generateWifiPassword(16) })
    setShow(true)
  }

  return (
    <div className="space-y-3">
      <Field label="Network name (SSID)" error={ssidError(value.ssid)}>
        <input
          className={FIELD}
          value={value.ssid}
          autoComplete="off"
          placeholder="e.g. Home-WiFi"
          onChange={(e) => onChange({ ...value, ssid: e.target.value })}
        />
      </Field>
      <Field label="Security" hint={securityHint}>
        <select
          className={SELECT}
          style={SELECT_ARROW}
          value={value.encryption}
          onChange={(e) => onChange({ ...value, encryption: e.target.value })}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
      {secured && (
        <Field
          label="Password"
          error={passwordError(value.key, !hasPassword, value.encryption)}
          hint={value.key ? undefined : hasPassword ? 'Leave empty to keep the current password.' : 'Minimum 8 characters.'}
        >
          <span className="flex gap-2">
            <input
              className={FIELD}
              type={show ? 'text' : 'password'}
              value={value.key}
              autoComplete="new-password"
              placeholder={hasPassword ? '••••••••' : 'Enter Wi-Fi password'}
              onChange={(e) => onChange({ ...value, key: e.target.value })}
            />
            <button
              type="button"
              className={SECONDARY}
              aria-label={show ? 'Hide password' : 'Show password'}
              title={show ? 'Hide password' : 'Show password'}
              disabled={revealing}
              onClick={() => void toggleShow()}
            >
              {revealing ? <Loader2 className="h-4 w-4 animate-spin" /> : show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              className={`${SECONDARY} shrink-0`}
              aria-label="Generate strong password"
              title="Generate strong 16-character password"
              onClick={handleGenerate}
            >
              <Dices className="h-4 w-4" />
              <span className="hidden sm:inline">Generate</span>
            </button>
          </span>
          {strength && (
            <span className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {[1, 2, 3].map((n) => (
                <span key={n} className={`h-1 w-8 rounded-full ${n <= strength.bars ? strength.tone : 'bg-slate-200 dark:bg-white/10'}`} />
              ))}
              {strength.label}
            </span>
          )}
        </Field>
      )}
      <Toggle label="Hide network name" checked={value.hidden} onChange={(hidden) => onChange({ ...value, hidden })} />
    </div>
  )
}

interface ChangeResult {
  ok: boolean
  requiresConfirm?: boolean
  error?: string
}

interface Review {
  title: string
  notes: string[]
  action: string
  danger?: boolean
  supportsSkipRollback?: boolean
  run: (skipRollback: boolean) => Promise<ChangeResult>
}

/** One item in the network grid. An extra network on two bands is a single card. */
interface NetworkItem {
  id: string
  kind: WifiSsidInfo['role']
  slot?: number
  main: WifiSsidInfo
  bands: WifiBand[]
  clientCount: number
}

interface RadioDraft {
  mode: WifiMode
  channel: number | 'auto'
  bandwidth: WifiChannelWidth
  txPowerPreset: WifiTxPowerPreset
}

function radioModeOptions(radio: WifiRadioInfo) {
  return (
    radio.modeOptions ??
    radio.supportedModes.map((name) => ({
      name,
      strict: false,
      maxWidthMhz: name === 'b/g' ? 20 : name === 'a/n/ac/ax' || name === 'a/n/ac' ? 80 : 40,
    }))
  )
}

function effectiveRadioWidth(radio: WifiRadioInfo, draft: RadioDraft): WifiChannelWidth {
  const options = radioModeOptions(radio)
  const option = options.find((o) => o.name === draft.mode)
  const selected = radio.allowedChannels.find((c) => c.channel === draft.channel)
  const modeLimit = option?.maxWidthMhz ?? 80
  const maxWidth = Math.min(modeLimit, selected?.maxWidthMhz ?? modeLimit)
  const widths = (radio.supportedBandwidths ?? ['auto', '20']).filter((w) => w === 'auto' || Number(w) <= maxWidth)
  return widths.includes(draft.bandwidth) ? draft.bandwidth : 'auto'
}

function isRadioDraftChanged(radio: WifiRadioInfo, draft: RadioDraft): boolean {
  const width = effectiveRadioWidth(radio, draft)
  return (
    draft.mode !== radio.mode ||
    draft.channel !== radio.channel ||
    width !== radio.bandwidth ||
    draft.txPowerPreset !== radio.txPowerPreset
  )
}

function groupNetworks(data: WifiOverviewResponse): NetworkItem[] {
  const out: NetworkItem[] = []
  for (const info of data.ssids) {
    if (info.role === 'guest' && data.guest.supported === false) continue
    const same = info.slot === undefined ? undefined : out.find((n) => n.slot === info.slot)
    if (same) {
      same.bands.push(info.band)
      same.clientCount += info.clientCount
    } else {
      out.push({
        id: info.sectionId,
        kind: info.role,
        slot: info.slot,
        main: info.role === 'guest' ? { ...info, enabled: data.guest.enabled } : info,
        bands: [info.band],
        clientCount: info.clientCount,
      })
    }
  }
  const order = { primary: 0, extra: 1, guest: 2 }
  return out.sort((a, b) => order[a.kind] - order[b.kind])
}

function shareTarget(item: NetworkItem): WifiQrTarget {
  const s = item.main
  return {
    sectionId: s.sectionId,
    ssid: s.ssid,
    band: s.band,
    bands: item.bands,
    role: s.role === 'guest' ? 'guest' : 'primary',
    encryption: s.encryption,
    hidden: s.hidden,
    hasPassword: s.hasPassword,
  }
}

function restartNotes(data: WifiOverviewResponse, lanPortsChange = false, skipRollback = false): string[] {
  const notes = [
    lanPortsChange
      ? 'All Wi-Fi devices disconnect for 10 to 20 seconds. Wired devices and the internet may also drop for a moment while the router updates its LAN ports.'
      : 'All Wi-Fi devices disconnect for 10 to 20 seconds. Wired devices and the internet connection stay up.',
  ]
  if (data.adminConnection?.type === 'wifi') {
    notes.push(
      skipRollback
        ? 'You are on Wi-Fi now and rollback is skipped. Reconnect afterwards — changes will NOT revert automatically.'
        : 'You are on Wi-Fi now. Reconnect afterwards and keep the change here, or it is undone automatically.'
    )
  }
  return notes
}

const SkipRollbackOption: React.FC<{
  checked: boolean
  onChange: (next: boolean) => void
  onWifi?: boolean
  disabled?: boolean
}> = ({ checked, onChange, onWifi, disabled }) => (
  <label
    className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${
      checked
        ? 'border-amber-400/50 bg-amber-500/10'
        : 'border-slate-200/80 bg-white/50 hover:border-slate-300/90 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20'
    } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
  >
    <input
      type="checkbox"
      className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className="min-w-0">
      <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
        Apply immediately (skip 90s rollback)
      </span>
      <span
        className={`mt-0.5 block text-[11px] leading-relaxed ${
          checked
            ? 'text-amber-800 dark:text-amber-200'
            : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {checked
          ? onWifi
            ? 'Warning: you are connected via Wi-Fi. Changes apply permanently without confirmation — a wrong password or mode can lock you out.'
            : 'Rollback disabled: changes will be committed immediately without the 90-second confirmation window.'
          : 'Off by default (safe mode): Wi-Fi changes roll back automatically after 90s unless you click Keep change.'}
      </span>
    </span>
  </label>
)

/** Turns a network on or off without touching its other settings */
function toggleNetwork(settings: DashboardSettings, data: WifiOverviewResponse, item: NetworkItem): Review {
  const on = !item.main.enabled
  const { main } = item
  if (item.kind === 'guest') {
    const guest = data.guest
    return {
      title: on ? `Turn on ${guest.ssid}?` : `Turn off ${guest.ssid}?`,
      action: on ? 'Turn on' : 'Turn off',
      supportsSkipRollback: on,
      notes: on
        ? ['Guests get internet only.', 'If Wi-Fi has to restart, all Wi-Fi devices disconnect for 10 to 20 seconds.']
        : ['Guests are disconnected. Your other networks are not affected.'],
      run: (skipRollback) =>
        setGuestWifi(settings, {
          enabled: on,
          ssid: guest.ssid,
          encryption: guest.encryption,
          hidden: main.hidden,
          isolate: true,
          durationHours: guest.durationHours,
          bandwidthCapKbps: guest.bandwidthCapKbps ?? 0,
          skipRollback: skipRollback || undefined,
        }),
    }
  }
  const notes = restartNotes(data)
  if (!on) notes.unshift(`Devices on ${main.ssid} lose their connection until you turn it on again.`)
  return {
    title: on ? `Turn on ${main.ssid}?` : `Turn off ${main.ssid}?`,
    action: on ? 'Turn on' : 'Turn off',
    supportsSkipRollback: true,
    notes,
    run: (skipRollback) =>
      item.kind === 'extra' && item.slot !== undefined
        ? saveWifiNetwork(settings, {
            slot: item.slot,
            ssid: main.ssid,
            encryption: main.encryption,
            hidden: main.hidden,
            isolate: Boolean(main.isolate),
            vlanId: main.vlanId ?? 0,
            vlanMode: main.vlanId ? (main.vlanMode ?? 'lan_routed') : undefined,
            bands: item.bands,
            enabled: on,
            skipRollback: skipRollback || undefined,
          })
        : saveWifiSsid(settings, {
            sectionId: main.sectionId,
            ssid: main.ssid,
            encryption: main.encryption,
            hidden: main.hidden,
            isolate: Boolean(main.isolate),
            enabled: on,
            skipRollback: skipRollback || undefined,
          }),
  }
}

const Dialog: React.FC<{
  title: string
  subtitle?: string
  maxWidthClass?: string
  busy?: boolean
  onClose: () => void
  footer: React.ReactNode
  children: React.ReactNode
}> = ({ title, subtitle, maxWidthClass = 'max-w-lg', busy, onClose, footer, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`glass-panel-strong flex max-h-[92dvh] w-full ${maxWidthClass} flex-col rounded-t-3xl shadow-2xl sm:rounded-3xl`}
      >
        <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/[0.06] dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 sm:px-6">{children}</div>
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 px-5 py-4 dark:border-white/10 sm:px-6">
          {footer}
        </footer>
      </div>
    </div>
  )
}

const Impact: React.FC<{ notes: string[] }> = ({ notes }) =>
  notes.length === 0 ? null : (
    <ul className="space-y-1.5 rounded-2xl bg-amber-500/12 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-100">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  )

const FormError: React.FC<{ text: string | null }> = ({ text }) =>
  text ? (
    <p role="alert" className="rounded-2xl bg-rose-500/12 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
      {text}
    </p>
  ) : null

interface EditorProps {
  data: WifiOverviewResponse
  settings: DashboardSettings
  onClose: () => void
  onSaved: (res: ChangeResult) => void
  onReveal: (sectionId: string) => Promise<string | null>
  onDelete: (item: NetworkItem) => void
}

/** Unified Add / Edit Wi-Fi & Radio configuration modal */
const NetworkEditor: React.FC<EditorProps & { item: NetworkItem | null }> = ({
  data,
  item,
  settings,
  onClose,
  onSaved,
  onReveal,
  onDelete,
}) => {
  const main = item?.main
  const kind = item?.kind ?? 'extra'
  const guest = data.guest

  const [creds, setCreds] = useState<Credentials>({
    ssid: main?.ssid ?? '',
    encryption: main ? (main.encryption || 'none') : 'psk2',
    key: '',
    hidden: main?.hidden ?? false,
  })
  const [bands, setBands] = useState<WifiBand[]>(item?.bands ?? ['2.4G', '5G'])
  const [isolate, setIsolate] = useState(kind === 'guest' ? true : Boolean(main?.isolate))
  const [vlanMode, setVlanMode] = useState<'none' | WifiVlanMode>(
    main?.vlanId ? (main.vlanMode ?? 'lan_routed') : 'none'
  )
  const [vlan, setVlan] = useState(main?.vlanId ? String(main.vlanId) : '')
  const [hours, setHours] = useState(guest.durationHours)
  const [cap, setCap] = useState(guest.bandwidthCapKbps ?? 0)
  const [radioDrafts, setRadioDrafts] = useState<Record<string, RadioDraft>>(() => {
    const init: Record<string, RadioDraft> = {}
    for (const r of data.radios) {
      init[r.id] = {
        mode: r.mode,
        channel: r.channel,
        bandwidth: r.bandwidth,
        txPowerPreset: r.txPowerPreset,
      }
    }
    return init
  })
  const [activeRadioBand, setActiveRadioBand] = useState<WifiBand>(item?.bands[0] ?? '2.4G')
  const [skipRollback, setSkipRollback] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Radios applicable to the bands selected for this network
  const activeRadios = data.radios.filter((r) => bands.includes(r.band))
  const selectedRadio =
    activeRadios.find((r) => r.band === activeRadioBand) ?? activeRadios[0] ?? data.radios[0] ?? null

  useEffect(() => {
    if (activeRadios.length > 0 && !activeRadios.some((r) => r.band === activeRadioBand)) {
      setActiveRadioBand(activeRadios[0].band)
    }
  }, [activeRadios, activeRadioBand])

  const hasPassword = main?.hasPassword ?? false
  const lanVlanRange = data.extraNetworks?.vlan
  const wanVlanRange = data.extraNetworks?.wanVlan ?? { min: 2, max: 4094, parent: 'eth0' }
  const wanVlanSupportedOnBackend = Boolean(data.extraNetworks?.wanVlan)
  const canEditBands = kind === 'extra'
  const canEditVlan = kind === 'extra'
  const canEditIsolate = kind !== 'guest'

  const initialVlanMode: 'none' | WifiVlanMode = main?.vlanId ? (main.vlanMode ?? 'lan_routed') : 'none'
  const activeVlanRange = vlanMode === 'wan_bridge' ? wanVlanRange : lanVlanRange
  const vlanId = canEditVlan ? (vlanMode === 'none' ? 0 : vlan === '' ? -1 : Number(vlan)) : (main?.vlanId ?? 0)
  const vlanError =
    canEditVlan && vlanMode !== 'none'
      ? !activeVlanRange
        ? 'Local routed VLANs are not available in the current router work mode.'
        : vlan === ''
          ? `Enter a VLAN ID (${activeVlanRange.min}–${activeVlanRange.max}).`
          : !Number.isInteger(vlanId) || vlanId < activeVlanRange.min || vlanId > activeVlanRange.max
            ? vlanMode === 'wan_bridge'
              ? `Use a WAN VLAN ID from ${activeVlanRange.min} to ${activeVlanRange.max}.`
              : `Use a Local VLAN ID from ${activeVlanRange.min} to ${activeVlanRange.max}. The router uses 1 to 4 for its own LAN ports.`
            : null
      : null
  const effectiveVlanId = canEditVlan && vlanMode !== 'none' ? Math.max(0, vlanId) : 0
  const vlanChanged =
    canEditVlan &&
    (vlanMode !== initialVlanMode || effectiveVlanId !== (main?.vlanId ?? 0))
  const lanSwitchWillChange =
    kind === 'extra' &&
    vlanChanged &&
    (vlanMode === 'lan_routed' || initialVlanMode === 'lan_routed')

  const invalid =
    ssidError(creds.ssid) !== null ||
    (creds.encryption !== 'none' && passwordError(creds.key, !hasPassword, creds.encryption) !== null) ||
    bands.length === 0 ||
    vlanError !== null

  const credsChanged =
    !main ||
    creds.ssid !== main.ssid ||
    creds.encryption !== main.encryption ||
    creds.key !== '' ||
    creds.hidden !== main.hidden

  const networkChanged =
    credsChanged ||
    (canEditIsolate && isolate !== Boolean(main?.isolate)) ||
    (kind === 'extra' &&
      (vlanChanged || [...bands].sort().join() !== [...(item?.bands ?? [])].sort().join())) ||
    (kind === 'guest' && (hours !== guest.durationHours || cap !== (guest.bandwidthCapKbps ?? 0)))

  const changedRadios: {
    radio: WifiRadioInfo
    draft: RadioDraft
    payload: SaveWifiRadioPayload
    radioCoreChanged: boolean
    usesDfs: boolean
    strictChanged: boolean
    cacSeconds?: number
  }[] = []

  for (const r of activeRadios) {
    const draft = radioDrafts[r.id]
    if (!draft || !isRadioDraftChanged(r, draft)) continue
    const width = effectiveRadioWidth(r, draft)
    const opts = radioModeOptions(r)
    const opt = opts.find((o) => o.name === draft.mode)
    const chObj = r.allowedChannels.find((c) => c.channel === draft.channel)
    changedRadios.push({
      radio: r,
      draft,
      payload: {
        radioId: r.id,
        mode: draft.mode,
        channel: draft.channel,
        bandwidth: width,
        txPowerPreset: draft.txPowerPreset,
      },
      radioCoreChanged: draft.mode !== r.mode || draft.channel !== r.channel || width !== r.bandwidth,
      usesDfs: Boolean(chObj?.dfs) && r.channel !== draft.channel,
      strictChanged: draft.mode !== r.mode && Boolean(opt?.strict),
      cacSeconds: chObj?.cacSeconds,
    })
  }

  const anyChanged = networkChanged || changedRadios.length > 0
  const live = !main || main.enabled
  const anyRadioCoreChanged = changedRadios.some((c) => c.radioCoreChanged)
  const willNeedConfirm =
    (networkChanged && live && (kind !== 'guest' || credsChanged)) || changedRadios.length > 0

  const notes: string[] = []
  if ((networkChanged && live && (kind !== 'guest' || credsChanged)) || anyRadioCoreChanged) {
    notes.push(...restartNotes(data, lanSwitchWillChange, skipRollback))
    if (main && (creds.ssid !== main.ssid || creds.key || creds.encryption !== main.encryption)) {
      notes.push('Devices on this network have to join again, including cameras and smart home devices.')
    }
  }
  for (const cr of changedRadios) {
    if (cr.strictChanged) {
      notes.push(
        `On ${bandLabel(cr.radio.band)}, devices without ${modeLabel(cr.draft.mode).replace(' only', '')} support can no longer connect. Check cameras and smart home devices first.`
      )
    }
    if (cr.usesDfs) {
      notes.push(
        `Channel ${cr.draft.channel} on ${bandLabel(cr.radio.band)} is shared with radar. 5 GHz stays off for about ${cr.cacSeconds ?? 60} seconds while the router checks it.`
      )
    }
  }
  if (kind === 'extra' && vlanChanged && vlanMode === 'lan_routed' && effectiveVlanId !== 0) {
    notes.push('Local Routed VLAN: devices receive DHCP from Ruijie, cannot open this dashboard, and cannot initiate connections to your Main LAN.')
  }
  if (kind === 'extra' && vlanChanged && vlanMode === 'wan_bridge' && effectiveVlanId !== 0) {
    notes.push(
      `WAN VLAN Bridge: traffic bridges directly to ${wanVlanRange.parent ?? 'eth0'}.${effectiveVlanId} (Layer-2 passthrough) with no DHCP or NAT on Ruijie. Active PPPoE WAN and Local Routed VLANs stay uninterrupted.`
    )
  }
  if (kind === 'guest' && cap > 0 && cap !== guest.bandwidthCapKbps) {
    notes.push('A speed limit turns off hardware acceleration, which can lower top speeds for the whole network.')
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    const key = creds.encryption !== 'none' && creds.key ? creds.key : undefined
    const shared = { ssid: creds.ssid, encryption: creds.encryption, key, hidden: creds.hidden }
    const radioPayloads = changedRadios.length > 0 ? changedRadios.map((c) => c.payload) : undefined

    let res: ChangeResult
    const skip = skipRollback || undefined
    // When only a single radio changed (and network fields are untouched), use saveWifiRadio directly
    if (!networkChanged && changedRadios.length === 1) {
      res = await saveWifiRadio(settings, { ...changedRadios[0].payload, skipRollback: skip })
    } else if (kind === 'guest') {
      res = await setGuestWifi(settings, {
        ...shared,
        enabled: guest.enabled,
        isolate: true,
        durationHours: hours,
        bandwidthCapKbps: cap,
        radios: radioPayloads,
        skipRollback: skip,
      })
    } else if (kind === 'extra') {
      res = await saveWifiNetwork(settings, {
        ...shared,
        slot: item?.slot,
        isolate,
        vlanId: effectiveVlanId,
        vlanMode: vlanMode === 'none' ? undefined : vlanMode,
        bands,
        enabled: live,
        radios: radioPayloads,
        skipRollback: skip,
      })
    } else {
      const primaryRadioChange = changedRadios.find((c) => c.radio.id === main?.radioId)
      res = await saveWifiSsid(settings, {
        ...shared,
        sectionId: item?.id ?? '',
        isolate,
        enabled: live,
        txPowerPreset:
          primaryRadioChange && !primaryRadioChange.radioCoreChanged
            ? primaryRadioChange.payload.txPowerPreset
            : undefined,
        radios: radioPayloads,
        skipRollback: skip,
      })
    }
    setBusy(false)
    if (res.ok) onSaved(res)
    else setError(res.error || 'The change was not saved.')
  }

  const updateRadioDraft = (radioId: string, patch: Partial<RadioDraft>) => {
    setRadioDrafts((prev) => ({
      ...prev,
      [radioId]: { ...prev[radioId], ...patch },
    }))
  }

  // Compute affected SSIDs for the currently selected radio tab
  const selectedRadioAffected = selectedRadio
    ? [
        ...new Set([
          ...data.ssids
            .filter((s) => s.radioId === selectedRadio.id)
            .map((s) => (item && s.sectionId === item.main.sectionId && creds.ssid.trim() ? creds.ssid.trim() : s.ssid)),
          ...(!item && creds.ssid.trim() && bands.includes(selectedRadio.band) ? [creds.ssid.trim()] : []),
        ]),
      ].filter(Boolean)
    : []

  const selectedDraft = selectedRadio ? radioDrafts[selectedRadio.id] : null
  const selectedOptions = selectedRadio ? radioModeOptions(selectedRadio) : []
  const selectedModeOption = selectedDraft ? selectedOptions.find((o) => o.name === selectedDraft.mode) : undefined
  const selectedChannelObj =
    selectedRadio && selectedDraft
      ? selectedRadio.allowedChannels.find((c) => c.channel === selectedDraft.channel)
      : undefined
  const selectedModeLimit = selectedModeOption?.maxWidthMhz ?? 80
  const selectedMaxWidth = Math.min(selectedModeLimit, selectedChannelObj?.maxWidthMhz ?? selectedModeLimit)
  const selectedWidths = selectedRadio
    ? (selectedRadio.supportedBandwidths ?? ['auto', '20']).filter(
        (w) => w === 'auto' || Number(w) <= selectedMaxWidth
      )
    : ['auto', '20']
  const selectedEffectiveWidth: WifiChannelWidth =
    selectedDraft && selectedWidths.includes(selectedDraft.bandwidth) ? selectedDraft.bandwidth : 'auto'

  const renderModes = (strict: boolean) =>
    selectedOptions
      .filter((o) => o.strict === strict)
      .map((o) => (
        <option key={o.name} value={o.name}>
          {modeLabel(o.name)}
        </option>
      ))

  return (
    <Dialog
      title={item ? `Edit ${item.main.ssid || 'network'}` : 'Add network'}
      subtitle={
        kind === 'guest'
          ? 'Guest network on 2.4 GHz, separated from your LAN'
          : kind === 'primary'
            ? `Main network on ${bandLabel(item?.bands[0] ?? '2.4G')} · includes shared radio settings`
            : item
              ? item.main.vlanId
                ? item.main.vlanMode === 'wan_bridge'
                  ? `Extra network on WAN VLAN ${item.main.vlanId} (${item.main.vlanInterface || `eth0.${item.main.vlanId}`} L2 bridge)`
                  : `Extra network on Local Routed VLAN ${item.main.vlanId}${item.main.subnet ? `, router address ${item.main.subnet}` : ''}`
                : 'Extra network on your LAN · includes shared radio settings'
              : 'Configure SSID, VLAN mode, isolation and shared radio settings'
      }
      maxWidthClass="max-w-xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {item?.kind === 'extra' && (
            <button type="button" className={`${DANGER} mr-auto`} disabled={busy} onClick={() => onDelete(item)}>
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button type="button" className={SECONDARY} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={PRIMARY} disabled={busy || invalid || !anyChanged} onClick={() => void save()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {item ? 'Save changes' : 'Create network'}
          </button>
        </>
      }
    >
      {/* Section 1: Network & Security */}
      <div className="space-y-4">
        <CredentialFields
          value={creds}
          onChange={setCreds}
          current={main ? (main.encryption || 'none') : 'psk2'}
          hasPassword={hasPassword}
          onReveal={() => (main ? onReveal(main.sectionId) : Promise.resolve(null))}
        />

        {/* Bands — synchronized across Add and Edit */}
        <fieldset>
          <legend className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Bands</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['2.4G', '5G'] as const).map((band) => {
              const on = bands.includes(band)
              const missingBand = bands.length === 0
              return (
                <label
                  key={band}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all ${
                    canEditBands ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                  } ${
                    on
                      ? 'border-sky-500 bg-sky-500/12 text-sky-900 shadow-xs ring-1 ring-sky-500/25 dark:border-sky-400/75 dark:bg-sky-500/18 dark:text-sky-100'
                      : missingBand
                        ? 'border-rose-400/90 bg-white/90 text-slate-700 shadow-2xs hover:border-rose-500 dark:border-rose-500/60 dark:bg-slate-900/60 dark:text-slate-200'
                        : 'border-slate-300/90 bg-white/90 text-slate-700 shadow-2xs hover:border-sky-400/70 hover:bg-white dark:border-white/20 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:bg-slate-900/80'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-sky-600"
                    checked={on}
                    disabled={!canEditBands}
                    onChange={() => {
                      if (!canEditBands) return
                      setBands(on ? bands.filter((b) => b !== band) : [...bands, band])
                    }}
                  />
                  {bandLabel(band)}
                </label>
              )
            })}
          </div>
          {bands.length === 0 && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Choose at least one band.</p>}
          {!canEditBands && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {kind === 'guest'
                ? 'Guest Wi-Fi runs on the dedicated 2.4 GHz radio slot.'
                : `This main network is permanently bound to the ${bandLabel(bands[0] ?? '2.4G')} radio.`}
            </p>
          )}
        </fieldset>

        {/* VLAN Mode & ID — synchronized across Add and Edit */}
        <div className="space-y-2.5">
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Network / VLAN Mode
            </legend>
            {canEditVlan ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      id: 'none' as const,
                      title: 'Main LAN',
                      desc: 'No VLAN (br-lan)',
                      activeCls:
                        'border-sky-500 bg-sky-500/12 text-sky-900 ring-1 ring-sky-500/25 dark:border-sky-400/75 dark:bg-sky-500/18 dark:text-sky-100',
                    },
                    {
                      id: 'lan_routed' as const,
                      title: 'Local Routed VLAN',
                      desc: 'LAN 1–4 tagged + Ruijie DHCP',
                      activeCls:
                        'border-teal-500 bg-teal-500/12 text-teal-900 ring-1 ring-teal-500/25 dark:border-teal-400/75 dark:bg-teal-500/18 dark:text-teal-100',
                      disabled: !lanVlanRange,
                    },
                    {
                      id: 'wan_bridge' as const,
                      title: 'WAN VLAN Bridge',
                      desc: `${wanVlanRange.parent ?? 'eth0'} L2 · MikroTik Hotspot`,
                      activeCls:
                        'border-amber-500 bg-amber-500/12 text-amber-900 ring-1 ring-amber-500/25 dark:border-amber-400/75 dark:bg-amber-500/18 dark:text-amber-100',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = vlanMode === opt.id
                  const isDisabled = 'disabled' in opt && Boolean(opt.disabled)
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        setVlanMode(opt.id)
                        if (opt.id === 'none') setVlan('')
                      }}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected
                          ? `${opt.activeCls} shadow-xs`
                          : 'border-slate-300/90 bg-white/90 text-slate-700 shadow-2xs hover:border-sky-400/70 hover:bg-white dark:border-white/20 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-sky-400/50'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.title}</span>
                      <span className="mt-0.5 text-[10.5px] leading-snug opacity-80">{opt.desc}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <input
                className={FIELD}
                disabled
                aria-label="Network / VLAN Mode"
                value={kind === 'guest' ? 'Isolated Guest Subnet (br-guest)' : 'Main LAN (br-lan)'}
              />
            )}
            {!canEditVlan && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {kind === 'guest'
                  ? 'Guest Wi-Fi automatically uses its own isolated subnet (br-guest).'
                  : 'Main networks always stay on your primary LAN (br-lan).'}
              </p>
            )}
          </fieldset>

          {canEditVlan && vlanMode !== 'none' && (
            <Field
              label={vlanMode === 'wan_bridge' ? 'WAN VLAN ID' : 'Local VLAN ID'}
              error={vlanError}
              hint={
                vlanMode === 'wan_bridge'
                  ? `Pure Layer-2 bridge to WAN port (${wanVlanRange.parent ?? 'eth0'}.${vlan || '<id>'}). No DHCP or NAT on Ruijie — clients get IP and captive login directly from upstream (e.g. MikroTik Hotspot) while PPPoE WAN & Local VLANs stay active.`
                  : 'Tagged on LAN ports 1–4 (eth1.<id>). Gets its own isolated subnet & DHCP server on Ruijie.'
              }
            >
              <div className="flex items-center gap-2">
                <input
                  className={FIELD}
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  placeholder={vlanMode === 'wan_bridge' ? 'e.g. 100 (2–4094)' : 'e.g. 10 (5–4094)'}
                  aria-label="VLAN ID"
                  value={vlan}
                  onChange={(e) => setVlan(e.target.value.replace(/\D/g, ''))}
                />
                {vlan && !vlanError && (
                  <span
                    className={`font-mono-tabular shrink-0 rounded-xl px-2.5 py-2 text-[11px] font-semibold ${
                      vlanMode === 'wan_bridge'
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {vlanMode === 'wan_bridge'
                      ? `${wanVlanRange.parent ?? 'eth0'}.${vlan} (L2)`
                      : `eth1.${vlan} (L3)`}
                  </span>
                )}
              </div>
              {vlanMode === 'wan_bridge' && !wanVlanSupportedOnBackend && (
                <span className="mt-1.5 block rounded-xl bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                  Deploy the updated dashboard-wifi-manager script to the router to activate WAN VLAN Bridge.
                </span>
              )}
            </Field>
          )}
        </div>

        {/* Client isolation — synchronized across Add and Edit */}
        <Toggle
          label="Keep its Wi-Fi devices from seeing each other"
          hint={kind === 'guest' ? 'Always enforced on Guest Wi-Fi for security.' : undefined}
          checked={isolate}
          disabled={!canEditIsolate}
          onChange={setIsolate}
        />

        {/* Guest-specific timer & speed cap */}
        {kind === 'guest' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Turn off after">
              <select className={SELECT} style={SELECT_ARROW} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {DURATIONS.map((d) => (
                  <option key={d.hours} value={d.hours}>
                    {d.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Speed limit (all guests)">
              <select className={SELECT} style={SELECT_ARROW} value={cap} onChange={(e) => setCap(Number(e.target.value))}>
                {!SPEED_CAPS.some((c) => c.kbps === cap) && <option value={cap}>{cap} Kbps</option>}
                {SPEED_CAPS.map((c) => (
                  <option key={c.kbps} value={c.kbps}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </div>

      {/* Section 2: Unified Radio Settings */}
      {selectedRadio && selectedDraft && (
        <section className="glass-inset space-y-3.5 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Radio className="h-4 w-4" />
              </span>
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  Radio Settings · {bandLabel(selectedRadio.band)}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Country {selectedRadio.country ?? 'unknown'} ·{' '}
                  {selectedRadio.status === 'up' ? `Live Ch ${selectedRadio.activeChannel ?? selectedRadio.channel}` : 'Radio off'}
                </p>
              </div>
            </div>

            {activeRadios.length > 1 && (
              <div
                className="inline-flex rounded-xl bg-slate-900/[0.06] p-0.5 dark:bg-white/[0.08]"
                role="tablist"
                aria-label="Radio band"
              >
                {activeRadios.map((r) => {
                  const active = r.band === selectedRadio.band
                  const dirty = radioDrafts[r.id] ? isRadioDraftChanged(r, radioDrafts[r.id]) : false
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveRadioBand(r.band)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {bandLabel(r.band)}
                      {dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Explicit notice that radio settings affect ALL SSIDs sharing the same radio band */}
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-100">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
            <div className="min-w-0 leading-relaxed">
              <p className="font-semibold">
                Radio settings apply to all SSIDs sharing the {bandLabel(selectedRadio.band)} band.
              </p>
              {selectedRadioAffected.length > 0 && (
                <p className="mt-0.5 text-[11px] text-amber-800/90 dark:text-amber-200/90">
                  Affected SSIDs: <span className="font-semibold">{selectedRadioAffected.join(', ')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Signal strength */}
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Signal strength</span>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]"
              role="radiogroup"
              aria-label="Signal strength"
            >
              {TX_OPTIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={selectedDraft.txPowerPreset === o.id}
                  onClick={() => updateRadioDraft(selectedRadio.id, { txPowerPreset: o.id })}
                  className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                    selectedDraft.txPowerPreset === o.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              {TX_OPTIONS.find((o) => o.id === selectedDraft.txPowerPreset)?.hint}
            </span>
          </div>

          {/* Wi-Fi mode */}
          <Field
            label="Wi-Fi mode"
            hint={
              selectedModeOption?.strict || !selectedRadio.modeOptions
                ? undefined
                : `AX only is not offered: the router driver has no way to refuse ${selectedRadio.band === '5G' ? 'AC' : 'N'} devices.`
            }
          >
            <select
              className={SELECT}
              style={SELECT_ARROW}
              value={selectedDraft.mode}
              onChange={(e) => updateRadioDraft(selectedRadio.id, { mode: e.target.value })}
            >
              {!selectedModeOption && <option value={selectedDraft.mode}>{modeLabel(selectedDraft.mode)}</option>}
              <optgroup label="Mixed">{renderModes(false)}</optgroup>
              {selectedOptions.some((o) => o.strict) && <optgroup label="Refuse older devices">{renderModes(true)}</optgroup>}
            </select>
          </Field>

          {/* Channel & Channel Width */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Channel">
              <select
                className={SELECT}
                style={SELECT_ARROW}
                value={String(selectedDraft.channel)}
                onChange={(e) =>
                  updateRadioDraft(selectedRadio.id, {
                    channel: e.target.value === 'auto' ? 'auto' : Number(e.target.value),
                  })
                }
              >
                <option value="auto">Auto</option>
                {selectedRadio.channel !== 'auto' &&
                  !selectedRadio.allowedChannels.some((c) => c.channel === selectedRadio.channel) && (
                    <option value={selectedRadio.channel}>{selectedRadio.channel}</option>
                  )}
                {selectedRadio.allowedChannels.map((c) => (
                  <option key={c.channel} value={c.channel}>
                    {c.channel}
                    {c.dfs ? ' (DFS)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Channel width">
              <select
                className={SELECT}
                style={SELECT_ARROW}
                value={selectedEffectiveWidth}
                onChange={(e) =>
                  updateRadioDraft(selectedRadio.id, { bandwidth: e.target.value as WifiChannelWidth })
                }
              >
                {selectedWidths.map((w) => (
                  <option key={w} value={w}>
                    {w === 'auto' ? 'Auto' : `${w} MHz`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </section>
      )}

      {willNeedConfirm && (
        <SkipRollbackOption
          checked={skipRollback}
          onChange={setSkipRollback}
          onWifi={data.adminConnection?.type === 'wifi'}
          disabled={busy}
        />
      )}

      <Impact notes={notes} />
      <FormError text={error} />
    </Dialog>
  )
}

const NetworkCard: React.FC<{
  item: NetworkItem
  data: WifiOverviewResponse
  radiosByBand: Partial<Record<WifiBand, WifiRadioInfo>>
  locked: boolean
  onToggle: () => void
  onEdit: () => void
  onShare: () => void
  onDelete?: () => void
}> = ({ item, data, radiosByBand, locked, onToggle, onEdit, onShare, onDelete }) => {
  const { main } = item
  const guest = item.kind === 'guest' ? data.guest : null
  const [now, setNow] = useState(() => Date.now() / 1000)
  const expiresAt = guest?.expiresAt

  useEffect(() => {
    if (!expiresAt) return
    const timer = setInterval(() => setNow(Date.now() / 1000), 30000)
    return () => clearInterval(timer)
  }, [expiresAt])

  const minutesLeft = expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 60)) : null
  const speedCapLabel = guest ? formatSpeedCap(guest.bandwidthCapKbps) : null
  const isOpen = main.encryption === 'none'

  const itemRadios = item.bands.map((b) => radiosByBand[b]).filter((r): r is WifiRadioInfo => Boolean(r))
  const channelSummary =
    itemRadios.length > 0
      ? itemRadios.map((r) => `Ch ${r.activeChannel ?? r.channel}`).join(' / ')
      : '—'
  const widthSummary =
    itemRadios.length === 0
      ? '—'
      : itemRadios.length === 1
        ? itemRadios[0].activeBandwidthMhz
          ? `${itemRadios[0].activeBandwidthMhz} MHz`
          : itemRadios[0].bandwidth === 'auto'
            ? 'Auto'
            : `${itemRadios[0].bandwidth} MHz`
        : `${itemRadios.map((r) => (r.activeBandwidthMhz ? `${r.activeBandwidthMhz}` : r.bandwidth)).join('/')} MHz`
  const txSummary =
    itemRadios.length === 0
      ? '—'
      : itemRadios.length === 1
        ? TX_OPTIONS.find((o) => o.id === itemRadios[0].txPowerPreset)?.label ?? '—'
        : itemRadios.map((r) => TX_OPTIONS.find((o) => o.id === r.txPowerPreset)?.label ?? '—').join(' / ')

  const isWanVlan = Boolean(main.vlanId && main.vlanMode === 'wan_bridge')
  const isLanVlan = Boolean(main.vlanId && !isWanVlan)

  const iconGradient = !main.enabled
    ? 'bg-slate-200/80 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500'
    : item.kind === 'guest'
      ? 'bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-md shadow-violet-500/25'
      : isWanVlan
        ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/25'
        : item.kind === 'extra'
          ? 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-md shadow-teal-500/25'
          : item.bands[0] === '5G'
            ? 'bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-md shadow-indigo-500/25'
            : 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25'

  const networkTitle = guest
    ? guest.isolationActive
      ? 'Guest Isolated'
      : guest.enabled
        ? 'No isolation'
        : 'Guest Subnet'
    : isWanVlan
      ? `WAN VLAN ${main.vlanId}`
      : isLanVlan
        ? `LAN VLAN ${main.vlanId}`
        : 'Main LAN'
  const networkSub = guest
    ? speedCapLabel
      ? `Cap ${speedCapLabel}`
      : minutesLeft !== null && main.enabled
        ? `Off in ${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`
        : 'Internet only'
    : isWanVlan
      ? `${main.vlanInterface || `eth0.${main.vlanId}`} · L2 Bridge`
      : isLanVlan
        ? main.subnet ? `${main.subnet} · Routed` : `${main.vlanInterface || `eth1.${main.vlanId}`} · Routed`
        : 'br-lan'

  const roleBadge =
    item.kind === 'guest'
      ? { label: 'Guest', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' }
      : item.kind === 'extra'
        ? { label: 'Extra', cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' }
        : { label: 'Main', cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' }

  return (
    <article
      className={`glass-panel glass-panel-hover flex flex-col justify-between rounded-3xl p-4 sm:p-5 ${
        !main.enabled ? 'opacity-80' : ''
      }`}
    >
      <div>
        {/* Card Header: Icon + SSID + Badges + Power Toggle */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${iconGradient}`}>
              {main.enabled ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    main.enabled ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                  }`}
                />
                <h4
                  className={`truncate text-[15px] font-semibold ${
                    main.enabled ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                  }`}
                  title={main.ssid}
                >
                  {main.ssid}
                </h4>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${roleBadge.cls}`}>
                  {roleBadge.label}
                </span>
                {item.bands.map((b) => (
                  <span
                    key={b}
                    className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${
                      b === '5G'
                        ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                        : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                    }`}
                  >
                    {bandLabel(b)}
                  </span>
                ))}
                {main.hidden && (
                  <span className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                    Hidden
                  </span>
                )}
                {main.vlanId && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${
                      main.enabled && !main.vlanActive
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : isWanVlan
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {isWanVlan ? <Globe className="h-3 w-3" /> : <Network className="h-3 w-3" />}
                    {isWanVlan ? `WAN VLAN ${main.vlanId} · Bridge` : `LAN VLAN ${main.vlanId} · Routed`}
                    {main.enabled && !main.vlanActive ? '!' : ''}
                  </span>
                )}
                {guest?.enabled && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${
                      guest.isolationActive
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {guest.isolationActive ? <ShieldCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {guest.isolationActive ? 'Isolated' : 'No isolation'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={main.enabled}
            aria-label={`${main.ssid} on`}
            disabled={locked}
            onClick={onToggle}
            className={`relative mt-1 h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
              main.enabled ? 'bg-sky-600' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-xs transition-all ${main.enabled ? 'left-5' : 'left-1'}`} />
          </button>
        </div>

        {/* Compact 4-column Telemetry Strip tuned for 2-column cards */}
        <dl className="glass-inset mt-4 grid grid-cols-2 gap-3 rounded-2xl px-3.5 py-3 sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {isOpen ? <LockOpen className="h-3 w-3 text-amber-500" /> : <Lock className="h-3 w-3 text-slate-400" />}
              Security
            </dt>
            <dd
              className={`mt-0.5 truncate text-xs font-semibold ${
                isOpen ? 'text-amber-700 dark:text-amber-300' : 'text-slate-800 dark:text-slate-100'
              }`}
            >
              {isOpen ? 'None (Open)' : formatWifiEncryptionLabel(main.encryption)}
            </dd>
            <dd className="truncate text-[10.5px] text-slate-400 dark:text-slate-500">
              {main.hidden ? 'Hidden SSID' : 'Visible'}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              <Users className="h-3 w-3 text-slate-400" />
              Clients
            </dt>
            <dd className="font-mono-tabular mt-0.5 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {main.enabled ? item.clientCount : 0} connected
            </dd>
            <dd className="truncate text-[10.5px] text-slate-400 dark:text-slate-500">
              {main.isolate || guest ? 'Client isolation' : 'Shared Wi-Fi'}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              <Radio className="h-3 w-3 text-slate-400" />
              Radio
            </dt>
            <dd className="font-mono-tabular mt-0.5 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {channelSummary}
            </dd>
            <dd className="font-mono-tabular truncate text-[10.5px] text-slate-400 dark:text-slate-500">
              {widthSummary} · {txSummary}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {isWanVlan ? (
                <Globe className="h-3 w-3 text-amber-500" />
              ) : isLanVlan ? (
                <Network className="h-3 w-3 text-teal-500" />
              ) : guest ? (
                <Network className="h-3 w-3 text-violet-500" />
              ) : (
                <Signal className="h-3 w-3 text-slate-400" />
              )}
              Network
            </dt>
            <dd
              className={`mt-0.5 truncate text-xs font-semibold ${
                isWanVlan
                  ? 'text-amber-800 dark:text-amber-300'
                  : isLanVlan
                    ? 'text-teal-800 dark:text-teal-300'
                    : 'text-slate-800 dark:text-slate-100'
              }`}
              title={networkTitle}
            >
              {networkTitle}
            </dd>
            <dd className="font-mono-tabular truncate text-[10.5px] text-slate-400 dark:text-slate-500" title={networkSub}>
              {networkSub}
            </dd>
          </div>
        </dl>

        {/* Guest active timer / speed limit badges when both apply */}
        {guest && speedCapLabel && minutesLeft !== null && main.enabled && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2 py-0.5 text-amber-800 dark:text-amber-200">
              <Clock className="h-3 w-3" />
              Off in {Math.floor(minutesLeft / 60)}h {minutesLeft % 60}m
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 px-2 py-0.5 text-sky-700 dark:text-sky-300">
              <Gauge className="h-3 w-3" />
              Cap {speedCapLabel}
            </span>
          </div>
        )}
      </div>

      {/* Card Footer Actions */}
      <div className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-3.5 dark:border-white/10">
        <button
          type="button"
          className={`${SECONDARY} flex-1 py-2`}
          disabled={!main.enabled}
          aria-label={`Share ${main.ssid} as QR`}
          onClick={onShare}
        >
          <QrCode className="h-3.5 w-3.5" />
          Share QR
        </button>
        <button
          type="button"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500/12 px-3 py-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-400/15 dark:text-sky-300 dark:hover:bg-sky-400/25"
          disabled={locked}
          aria-label={`Edit ${main.ssid}`}
          onClick={onEdit}
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </button>
        {onDelete && (
          <button
            type="button"
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-rose-200/80 bg-rose-500/[0.06] px-2.5 py-2 text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20"
            disabled={locked}
            aria-label={`Delete ${main.ssid}`}
            title={`Delete ${main.ssid}`}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  )
}

export const WifiGuestView: React.FC<{
  settings: DashboardSettings
  onPendingConfirmChange?: (pending: boolean) => void
}> = ({ settings, onPendingConfirmChange }) => {
  const [activeTab, setActiveTab] = useState<'networks' | 'analyzer'>('networks')
  const [data, setData] = useState<WifiOverviewResponse | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [review, setReview] = useState<Review | null>(null)
  const [reviewSkipRollback, setReviewSkipRollback] = useState(false)
  const [editorItem, setEditorItem] = useState<NetworkItem | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [share, setShare] = useState<WifiQrTarget | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [tick, setTick] = useState(() => Date.now())
  const loaded = useRef(false)

  const load = useCallback(async () => {
    const res = await fetchWifiOverview(settings)
    if (res.supported && res.data) {
      loaded.current = true
      setData(res.data)
      setState('ready')
      setOffline(false)
      setDeadline(res.data.pendingConfirm ? Date.now() + res.data.pendingConfirm.remainingSec * 1000 : null)
      return
    }
    // Losing contact is expected while the radios restart, so keep showing the last known state
    if (loaded.current) {
      setOffline(true)
      return
    }
    setState(res.error ? 'error' : 'unsupported')
    setError(res.error ?? null)
  }, [settings])

  const pending = data?.pendingConfirm ?? null
  const isPending = pending !== null
  useEffect(() => {
    if (state === 'ready') onPendingConfirmChange?.(isPending)
  }, [state, isPending, onPendingConfirmChange])
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    const loop = async () => {
      if (!document.hidden) await load()
      if (active) timer = setTimeout(() => void loop(), isPending ? POLL_PENDING_MS : POLL_MS)
    }
    void loop()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [load, isPending])

  useEffect(() => {
    if (!isPending) return
    const timer = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isPending])

  const reveal = useCallback((sectionId: string) => revealWifiKey(settings, sectionId), [settings])
  const revealForForm = useCallback(
    async (sectionId: string) => {
      const res = await revealWifiKey(settings, sectionId)
      if (res.ok && res.key) return res.key
      setNotice({ ok: false, text: res.error || 'Unable to load the password.' })
      return null
    },
    [settings]
  )
  const closeShare = useCallback(() => setShare(null), [])
  const closeEditor = useCallback(() => setEditorItem(undefined), [])
  const closeReview = useCallback(() => {
    setReview(null)
    setReviewSkipRollback(false)
  }, [])

  const openReview = (next: Review) => {
    setReviewSkipRollback(false)
    setReview(next)
  }

  const runReview = async () => {
    if (!review) return
    setBusy(true)
    const res = await review.run(reviewSkipRollback)
    setBusy(false)
    setReview(null)
    setReviewSkipRollback(false)
    setNotice(
      res.ok
        ? res.requiresConfirm
          ? null
          : { ok: true, text: 'Saved.' }
        : { ok: false, text: res.error || 'The change was not saved.' }
    )
    await load()
  }

  const onSaved = (res: ChangeResult) => {
    setEditorItem(undefined)
    setNotice(res.requiresConfirm ? null : { ok: true, text: 'Saved.' })
    void load()
  }

  const askDelete = (item: NetworkItem) => {
    const { slot } = item
    if (!data || slot === undefined) return
    setEditorItem(undefined)
    openReview({
      title: `Delete ${item.main.ssid}?`,
      action: 'Delete network',
      danger: true,
      supportsSkipRollback: item.main.enabled,
      notes: [
        `Devices that use ${item.main.ssid} can no longer connect.`,
        ...(item.main.enabled ? restartNotes(data) : []),
      ],
      run: (skipRollback) => deleteWifiNetwork(settings, slot, skipRollback),
    })
  }

  const settle = async (revert: boolean) => {
    if (!pending) return
    setBusy(true)
    const res = await confirmWifiChange(settings, pending.token, revert)
    setBusy(false)
    setNotice(
      res.ok
        ? { ok: true, text: revert ? 'Restoring the previous Wi-Fi settings. Wi-Fi restarts once more.' : 'Wi-Fi change kept.' }
        : { ok: false, text: res.error || 'No answer from the router. Try again.' }
    )
    await load()
  }

  if (state !== 'ready' || !data) {
    return (
      <section className="glass-panel flex flex-col items-center gap-3 rounded-3xl px-6 py-12 text-center">
        {state === 'loading' ? (
          <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
        ) : (
          <WifiOff className="h-6 w-6 text-slate-400" />
        )}
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {state === 'loading'
            ? 'Reading Wi-Fi settings...'
            : state === 'unsupported'
              ? 'Wi-Fi management is not installed on this router yet'
              : 'Unable to read Wi-Fi settings'}
        </h3>
        {state === 'unsupported' && (
          <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
            Deploy the current dashboard version to the router, then reload this page.
          </p>
        )}
        {state === 'error' && <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">{error}</p>}
        {state !== 'loading' && (
          <button type="button" className={SECONDARY} onClick={() => void load()}>
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
        )}
      </section>
    )
  }

  const remaining = deadline ? Math.max(0, Math.ceil((deadline - tick) / 1000)) : 0
  const locked = isPending || busy
  const networks = groupNetworks(data)
  const extra = data.extraNetworks
  const activeNetworkCount = networks.filter((n) => n.main.enabled).length
  const totalClients = networks.reduce((sum, n) => sum + (n.main.enabled ? n.clientCount : 0), 0)
  const radiosByBand: Partial<Record<WifiBand, WifiRadioInfo>> = {}
  for (const r of data.radios) radiosByBand[r.band] = r

  const editorProps = { data, settings, onClose: closeEditor, onSaved, onReveal: revealForForm, onDelete: askDelete }

  return (
    <div className="space-y-4">
      {pending && (
        <section role="status" className="rounded-3xl border border-amber-400/50 bg-amber-500/12 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                {offline || pending.phase === 'applying'
                  ? 'Applying Wi-Fi change...'
                  : `Keep this Wi-Fi change? Undone in ${remaining}s`}
              </h3>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200">
                {offline
                  ? 'Lost contact with the router. Reconnect to Wi-Fi if you use it.'
                  : pending.phase === 'applying'
                    ? pending.isDfs
                      ? 'Wi-Fi is restarting. 5 GHz takes over a minute because of the radar check.'
                      : 'Wi-Fi is restarting. This takes about 20 seconds.'
                    : `Changed: ${pending.summary || 'Wi-Fi settings'}. Check that your devices are back before you keep it.`}
              </p>
            </div>
            {!offline && pending.phase !== 'applying' && (
              <div className="flex gap-2">
                <button type="button" className={SECONDARY} disabled={busy} onClick={() => void settle(true)}>
                  <RotateCcw className="h-4 w-4" />
                  Undo now
                </button>
                <button type="button" className={PRIMARY} disabled={busy} onClick={() => void settle(false)}>
                  <Check className="h-4 w-4" />
                  Keep change
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {notice && (
        <p
          role="status"
          className={`rounded-2xl px-4 py-2.5 text-xs font-medium ${
            notice.ok
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-500/12 text-rose-800 dark:text-rose-200'
          }`}
        >
          {notice.text}
        </p>
      )}

      {(data.warnings ?? []).map((w) => (
        <p key={w} className="flex items-start gap-2 rounded-2xl bg-amber-500/12 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
          {w}
        </p>
      ))}

      {/* Compact Workspace Sub-Navigation Bar (consistent with NetworkView) */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 sm:px-4">
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]"
          role="tablist"
          aria-label="Wi-Fi sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'networks'}
            onClick={() => setActiveTab('networks')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'networks'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            Wi-Fi &amp; Guest
            <span
              className={`h-2 w-2 rounded-full ${
                isPending
                  ? 'bg-amber-500 animate-pulse-dot'
                  : activeNetworkCount > 0
                    ? 'bg-emerald-500'
                    : 'bg-slate-400'
              }`}
            />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analyzer'}
            onClick={() => setActiveTab('analyzer')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'analyzer'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Radar className="h-3.5 w-3.5" />
            Channel Analyzer &amp; RF
          </button>
        </div>

        {/* Live Wi-Fi Quick Glance */}
        <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
            {activeNetworkCount}/{networks.length} active
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
            <Users className="h-3 w-3" />
            {totalClients} clients
          </span>
          {data.radios.length > 0 && (
            <span className="hidden items-center gap-1 sm:inline-flex">
              {data.radios.map((r, idx) => (
                <React.Fragment key={r.id}>
                  {idx > 0 && ' · '}
                  {bandLabel(r.band)}{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    Ch {r.activeChannel ?? r.channel}
                  </strong>
                </React.Fragment>
              ))}
            </span>
          )}
        </div>
      </div>

      {activeTab === 'analyzer' ? (
        <WifiChannelAnalyzer
          settings={settings}
          wifiData={data}
          locked={locked}
          onApplied={(res) => {
            setNotice(
              res.ok
                ? res.requiresConfirm
                  ? null
                  : { ok: true, text: 'Channel change applied.' }
                : { ok: false, text: res.error || 'Channel change failed.' }
            )
            void load()
          }}
        />
      ) : (
        <>
      {/* Overview Header + Live Radio Telemetry Bar */}
      <section className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Wireless Networks</h3>
              <span className="font-mono-tabular rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {activeNetworkCount}/{networks.length} active
              </span>
              <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <Users className="h-3 w-3" />
                {totalClients} clients
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                <Globe className="h-3 w-3 text-slate-400" />
                {data.radios[0]?.country ?? '—'} · Steering{' '}
                {data.radios.some((r) => r.bandSteeringEnabled) ? 'On' : 'Off'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {extra
                ? extra.free > 0
                  ? `${extra.free} of ${extra.max} extra network slots available · Click Edit on any card to configure SSID and radio settings together.`
                  : `All ${extra.max} extra network slots are in use · Click Edit on any card to configure SSID and radio settings together.`
                : 'Adding extra networks needs a newer dashboard backend on the router.'}
            </p>
          </div>
          <button
            type="button"
            className={PRIMARY}
            disabled={locked || !extra || extra.free === 0}
            onClick={() => setEditorItem(null)}
          >
            <Plus className="h-4 w-4" />
            Add network
          </button>
        </div>

        {/* Compact Radio Status Strip (read-only glance; editing lives inside the unified Wi-Fi form) */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {data.radios.map((radio) => {
            const txLabel = TX_OPTIONS.find((o) => o.id === radio.txPowerPreset)?.label ?? 'Unknown'
            const ssidsOnBand = data.ssids.filter((s) => s.radioId === radio.id && s.enabled).length
            return (
              <div
                key={radio.id}
                className="glass-inset flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-2xl px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      radio.status === 'up' ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">{bandLabel(radio.band)} Radio</span>
                  <span className="rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300">
                    {ssidsOnBand} active
                  </span>
                </div>
                <div className="font-mono-tabular flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <span>
                    Ch <strong className="text-slate-900 dark:text-white">{radio.activeChannel ?? radio.channel}</strong>
                    {radio.channel === 'auto' ? ' (auto)' : ''}
                  </span>
                  <span>{radio.activeBandwidthMhz ? `${radio.activeBandwidthMhz} MHz` : radio.bandwidth}</span>
                  <span>{txLabel}</span>
                  <span className="text-slate-500 dark:text-slate-400">{modeLabel(radio.mode).replace(' (all devices)', '')}</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 2-Column Responsive SSID Card Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {networks.map((item) => (
          <NetworkCard
            key={item.id}
            item={item}
            data={data}
            radiosByBand={radiosByBand}
            locked={locked}
            onToggle={() => openReview(toggleNetwork(settings, data, item))}
            onEdit={() => setEditorItem(item)}
            onShare={() => setShare(shareTarget(item))}
            onDelete={item.kind === 'extra' ? () => askDelete(item) : undefined}
          />
        ))}
      </div>
        </>
      )}

      {editorItem !== undefined && !isPending && <NetworkEditor {...editorProps} item={editorItem} />}

      {review && (
        <Dialog
          title={review.title}
          busy={busy}
          onClose={closeReview}
          footer={
            <>
              <button type="button" className={SECONDARY} disabled={busy} onClick={closeReview}>
                Cancel
              </button>
              <button
                type="button"
                className={review.danger ? `${PRIMARY} !bg-rose-600 hover:!bg-rose-500` : PRIMARY}
                disabled={busy}
                onClick={() => void runReview()}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {review.action}
              </button>
            </>
          }
        >
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {review.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {review.supportsSkipRollback && (
            <SkipRollbackOption
              checked={reviewSkipRollback}
              onChange={setReviewSkipRollback}
              onWifi={data.adminConnection?.type === 'wifi'}
              disabled={busy}
            />
          )}
        </Dialog>
      )}

      <WifiQrModal open={share !== null} target={share} onClose={closeShare} onRevealPassword={reveal} />
    </div>
  )
}
