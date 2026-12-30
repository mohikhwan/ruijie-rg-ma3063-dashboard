import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import type {
  DashboardSettings,
  WifiBand,
  WifiChannelWidth,
  WifiEncryption,
  WifiOverviewResponse,
  WifiQrTarget,
  WifiRadioInfo,
  WifiSsidInfo,
  WifiTxPowerPreset,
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
import { WifiQrModal } from './WifiQrModal'

const POLL_MS = 10000
const POLL_PENDING_MS = 2000

const TX_OPTIONS: { id: WifiTxPowerPreset; label: string; hint: string }[] = [
  { id: 'low', label: 'Low', hint: 'Health mode, shortest range' },
  { id: 'medium', label: 'Medium', hint: 'Balanced' },
  { id: 'high', label: 'High', hint: 'Full coverage' },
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

const FIELD =
  'w-full rounded-xl border border-slate-200/90 bg-white/85 px-3 py-2 text-sm text-slate-800 outline-none focus:border-sky-400 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-100'
const SELECT = `${FIELD} appearance-none bg-no-repeat pr-9`
const SELECT_ARROW: React.CSSProperties = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
  backgroundPosition: 'right 0.75rem center',
}
const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200'

const DANGER =
  'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/12 disabled:opacity-50 dark:text-rose-300'
const ICON =
  'rounded-lg p-2 text-slate-500 hover:bg-slate-900/[0.06] hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-white/10'

function bandLabel(band: string): string {
  return band === '5G' ? '5 GHz' : '2.4 GHz'
}

function ssidError(ssid: string): string | null {
  const bytes = new TextEncoder().encode(ssid).length
  if (bytes < 1) return 'Enter a network name.'
  if (bytes > 32) return `Network name is too long (${bytes} of 32 bytes).`
  if (ssid.trim() !== ssid) return 'Network name cannot start or end with a space.'
  return null
}

function passwordError(key: string, required: boolean): string | null {
  if (!key) return required ? 'Enter a password.' : null
  if (/^[0-9a-fA-F]{64}$/.test(key)) return null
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

const Toggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({
  label,
  checked,
  onChange,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 py-1 text-left text-sm font-medium text-slate-700 disabled:opacity-50 dark:text-slate-200"
  >
    {label}
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-sky-600' : 'bg-slate-300 dark:bg-white/20'}`}>
      <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-5' : 'left-1'}`} />
    </span>
  </button>
)

interface Credentials {
  ssid: string
  encryption: WifiEncryption
  key: string
  hidden: boolean
}

/** Name, security and password fields shared by the main networks and the guest network */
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
  const options: WifiEncryption[] = ['psk2', 'sae-mixed']
  // Keep an unusual stock mode selectable so saving other fields does not change it silently
  if (!options.includes(current)) options.unshift(current)
  const strength = value.key ? passwordStrength(value.key) : null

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

  return (
    <div className="space-y-3">
      <Field label="Network name (SSID)" error={ssidError(value.ssid)}>
        <input
          className={FIELD}
          value={value.ssid}
          autoComplete="off"
          onChange={(e) => onChange({ ...value, ssid: e.target.value })}
        />
      </Field>
      <Field
        label="Security"
        hint={value.encryption === 'sae-mixed' ? 'Some older devices and cameras cannot join WPA2 / WPA3 networks.' : undefined}
      >
        <select
          className={SELECT}
          style={SELECT_ARROW}
          value={value.encryption}
          onChange={(e) => onChange({ ...value, encryption: e.target.value })}
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {formatWifiEncryptionLabel(o)}
            </option>
          ))}
        </select>
      </Field>
      {secured && (
        <Field
          label="Password"
          error={passwordError(value.key, !hasPassword)}
          hint={value.key ? undefined : 'Leave empty to keep the current password.'}
        >
          <span className="flex gap-2">
            <input
              className={FIELD}
              type={show ? 'text' : 'password'}
              value={value.key}
              autoComplete="new-password"
              placeholder={hasPassword ? '••••••••' : ''}
              onChange={(e) => onChange({ ...value, key: e.target.value })}
            />
            <button
              type="button"
              className={SECONDARY}
              aria-label={show ? 'Hide password' : 'Show password'}
              disabled={revealing}
              onClick={() => void toggleShow()}
            >
              {revealing ? <Loader2 className="h-4 w-4 animate-spin" /> : show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
  run: () => Promise<ChangeResult>
}

/** One row in the network list. An extra network on two bands is a single row. */
interface NetworkItem {
  id: string
  kind: WifiSsidInfo['role']
  slot?: number
  main: WifiSsidInfo
  bands: WifiBand[]
  clientCount: number
}

type Editor = { type: 'network'; item: NetworkItem | null } | { type: 'radio'; radio: WifiRadioInfo }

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

function shareTarget(s: WifiSsidInfo): WifiQrTarget {
  return {
    sectionId: s.sectionId,
    ssid: s.ssid,
    band: s.band,
    role: s.role === 'guest' ? 'guest' : 'primary',
    encryption: s.encryption,
    hidden: s.hidden,
    hasPassword: s.hasPassword,
  }
}

function restartNotes(data: WifiOverviewResponse, lanPortsChange = false): string[] {
  const notes = [
    lanPortsChange
      ? 'All Wi-Fi devices disconnect for 10 to 20 seconds. Wired devices and the internet may also drop for a moment while the router updates its LAN ports.'
      : 'All Wi-Fi devices disconnect for 10 to 20 seconds. Wired devices and the internet connection stay up.',
  ]
  if (data.adminConnection?.type === 'wifi') {
    notes.push('You are on Wi-Fi now. Reconnect afterwards and keep the change here, or it is undone automatically.')
  }
  return notes
}

/** Turns a network on or off without touching its other settings */
function toggleNetwork(settings: DashboardSettings, data: WifiOverviewResponse, item: NetworkItem): Review {
  const on = !item.main.enabled
  const { main } = item
  if (item.kind === 'guest') {
    const guest = data.guest
    return {
      title: on ? `Turn on ${guest.ssid}?` : `Turn off ${guest.ssid}?`,
      action: on ? 'Turn on' : 'Turn off',
      notes: on
        ? ['Guests get internet only.', 'If Wi-Fi has to restart, all Wi-Fi devices disconnect for 10 to 20 seconds.']
        : ['Guests are disconnected. Your other networks are not affected.'],
      run: () =>
        setGuestWifi(settings, {
          enabled: on,
          ssid: guest.ssid,
          encryption: guest.encryption,
          hidden: main.hidden,
          isolate: true,
          durationHours: guest.durationHours,
          bandwidthCapKbps: guest.bandwidthCapKbps ?? 0,
        }),
    }
  }
  const notes = restartNotes(data)
  if (!on) notes.unshift(`Devices on ${main.ssid} lose their connection until you turn it on again.`)
  return {
    title: on ? `Turn on ${main.ssid}?` : `Turn off ${main.ssid}?`,
    action: on ? 'Turn on' : 'Turn off',
    notes,
    run: () =>
      item.kind === 'extra' && item.slot !== undefined
        ? saveWifiNetwork(settings, {
            slot: item.slot,
            ssid: main.ssid,
            encryption: main.encryption,
            hidden: main.hidden,
            isolate: Boolean(main.isolate),
            vlanId: main.vlanId ?? 0,
            bands: item.bands,
            enabled: on,
          })
        : saveWifiSsid(settings, {
            sectionId: main.sectionId,
            ssid: main.ssid,
            encryption: main.encryption,
            hidden: main.hidden,
            enabled: on,
          }),
  }
}

const Dialog: React.FC<{
  title: string
  subtitle?: string
  busy?: boolean
  onClose: () => void
  footer: React.ReactNode
  children: React.ReactNode
}> = ({ title, subtitle, busy, onClose, footer, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="glass-panel-strong flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl shadow-2xl sm:rounded-3xl"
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
    encryption: !main || (kind === 'guest' && main.encryption === 'psk-mixed') ? 'psk2' : main.encryption,
    key: '',
    hidden: main?.hidden ?? false,
  })
  const [bands, setBands] = useState<WifiBand[]>(item?.bands ?? ['2.4G', '5G'])
  const [isolate, setIsolate] = useState(main?.isolate ?? false)
  const [vlan, setVlan] = useState(main?.vlanId ? String(main.vlanId) : '')
  const [hours, setHours] = useState(guest.durationHours)
  const [cap, setCap] = useState(guest.bandwidthCapKbps ?? 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hasPassword = main?.hasPassword ?? false
  const vlanRange = data.extraNetworks?.vlan
  const vlanId = vlan === '' ? 0 : Number(vlan)
  const vlanError =
    vlanRange && vlanId !== 0 && (!Number.isInteger(vlanId) || vlanId < vlanRange.min || vlanId > vlanRange.max)
      ? `Use a number from ${vlanRange.min} to ${vlanRange.max}. The router uses 1 to 4 itself.`
      : null
  const vlanChanged = vlanId !== (main?.vlanId ?? 0)
  const invalid =
    ssidError(creds.ssid) !== null ||
    (creds.encryption !== 'none' && passwordError(creds.key, !hasPassword) !== null) ||
    (kind === 'extra' && (bands.length === 0 || vlanError !== null))
  const credsChanged =
    !main ||
    creds.ssid !== main.ssid ||
    creds.encryption !== main.encryption ||
    creds.key !== '' ||
    creds.hidden !== main.hidden
  const changed =
    credsChanged ||
    (kind === 'extra' && (isolate !== Boolean(main?.isolate) || vlanChanged || [...bands].sort().join() !== [...(item?.bands ?? [])].sort().join())) ||
    (kind === 'guest' && (hours !== guest.durationHours || cap !== (guest.bandwidthCapKbps ?? 0)))

  const live = !main || main.enabled
  const notes: string[] = []
  if (changed && live && (kind !== 'guest' || credsChanged)) {
    notes.push(...restartNotes(data, kind === 'extra' && vlanChanged))
    if (main && (creds.ssid !== main.ssid || creds.key || creds.encryption !== main.encryption)) {
      notes.push('Devices on this network have to join again, including cameras and smart home devices.')
    }
  }
  if (kind === 'extra' && vlanChanged && vlanId !== 0) {
    notes.push('Devices on this VLAN cannot open this dashboard or start connections to your LAN.')
  }
  if (kind === 'guest' && cap > 0 && cap !== guest.bandwidthCapKbps) {
    notes.push('A speed limit turns off hardware acceleration, which can lower top speeds for the whole network.')
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    const key = creds.encryption !== 'none' && creds.key ? creds.key : undefined
    const shared = { ssid: creds.ssid, encryption: creds.encryption, key, hidden: creds.hidden }
    const res: ChangeResult =
      kind === 'guest'
        ? await setGuestWifi(settings, {
            ...shared,
            enabled: guest.enabled,
            isolate: true,
            durationHours: hours,
            bandwidthCapKbps: cap,
          })
        : kind === 'extra'
          ? await saveWifiNetwork(settings, { ...shared, slot: item?.slot, isolate, vlanId, bands, enabled: live })
          : await saveWifiSsid(settings, { ...shared, sectionId: item?.id ?? '', enabled: live })
    setBusy(false)
    if (res.ok) onSaved(res)
    else setError(res.error || 'The change was not saved.')
  }

  return (
    <Dialog
      title={item ? item.main.ssid || 'Edit network' : 'Add network'}
      subtitle={
        kind === 'guest'
          ? 'Guest network on 2.4 GHz, separated from your LAN'
          : kind === 'primary'
            ? `Main network on ${bandLabel(item?.bands[0] ?? '2.4G')}`
            : item
              ? item.main.vlanId
                ? `Extra network on VLAN ${item.main.vlanId}${item.main.subnet ? `, router address ${item.main.subnet}` : ''}`
                : 'Extra network on your LAN'
              : 'Without a VLAN ID, its devices can reach your LAN'
      }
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
          <button type="button" className={PRIMARY} disabled={busy || invalid || !changed} onClick={() => void save()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {item ? 'Save changes' : 'Create network'}
          </button>
        </>
      }
    >
      <CredentialFields
        value={creds}
        onChange={setCreds}
        current={main && kind !== 'guest' ? main.encryption : 'psk2'}
        hasPassword={hasPassword}
        onReveal={() => (main ? onReveal(main.sectionId) : Promise.resolve(null))}
      />
      {kind === 'extra' && (
        <>
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Bands</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['2.4G', '5G'] as const).map((band) => {
                const on = bands.includes(band)
                return (
                  <label
                    key={band}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium ${
                      on
                        ? 'border-sky-500 bg-sky-500/10 text-sky-800 dark:text-sky-200'
                        : 'border-slate-200/90 text-slate-600 dark:border-white/10 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-sky-600"
                      checked={on}
                      onChange={() => setBands(on ? bands.filter((b) => b !== band) : [...bands, band])}
                    />
                    {bandLabel(band)}
                  </label>
                )
              })}
            </div>
            {bands.length === 0 && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Choose at least one band.</p>}
          </fieldset>
          {vlanRange && (
            <Field
              label="VLAN ID (optional)"
              error={vlanError}
              hint={
                vlanId === 0
                  ? 'Leave empty to use your main LAN.'
                  : 'Gets its own subnet with internet access. Sent tagged on all LAN ports for managed switches and access points.'
              }
            >
              <input
                className={FIELD}
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                placeholder="Main LAN"
                aria-label="VLAN ID"
                value={vlan}
                onChange={(e) => setVlan(e.target.value.replace(/\D/g, ''))}
              />
            </Field>
          )}
          <Toggle label="Keep its Wi-Fi devices from seeing each other" checked={isolate} onChange={setIsolate} />
        </>
      )}
      {kind === 'guest' && (
        <div className="grid grid-cols-2 gap-3">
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
      <Impact notes={notes} />
      <FormError text={error} />
    </Dialog>
  )
}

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

function modeLabel(mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

const RadioEditor: React.FC<EditorProps & { radio: WifiRadioInfo }> = ({ data, radio, settings, onClose, onSaved }) => {
  const [mode, setMode] = useState(radio.mode)
  const [channel, setChannel] = useState<number | 'auto'>(radio.channel)
  const [width, setWidth] = useState<WifiChannelWidth>(radio.bandwidth)
  const [tx, setTx] = useState<WifiTxPowerPreset>(radio.txPowerPreset)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const options =
    radio.modeOptions ??
    radio.supportedModes.map((name) => ({ name, strict: false, maxWidthMhz: name === 'b/g' ? 20 : name === 'a/n/ac/ax' || name === 'a/n/ac' ? 80 : 40 }))
  const option = options.find((o) => o.name === mode)
  const selected = radio.allowedChannels.find((c) => c.channel === channel)
  const modeLimit = option?.maxWidthMhz ?? 80
  const maxWidth = Math.min(modeLimit, selected?.maxWidthMhz ?? modeLimit)
  const widths = (radio.supportedBandwidths ?? ['auto', '20']).filter((w) => w === 'auto' || Number(w) <= maxWidth)
  const effectiveWidth = widths.includes(width) ? width : 'auto'
  const affected = [...new Set(data.ssids.filter((s) => s.radioId === radio.id && s.enabled).map((s) => s.ssid))]
  const usesDfs = Boolean(selected?.dfs) && radio.channel !== channel
  const radioChanged = mode !== radio.mode || channel !== radio.channel || effectiveWidth !== radio.bandwidth
  const txChanged = tx !== radio.txPowerPreset

  const notes: string[] = []
  if (radioChanged) {
    notes.push(...restartNotes(data))
    if (mode !== radio.mode && option?.strict) {
      notes.push(`Devices without ${modeLabel(mode).replace(' only', '')} support can no longer connect. Check cameras and smart home devices first.`)
    }
    if (usesDfs) {
      notes.push(`Channel ${channel} is shared with radar. 5 GHz stays off for about ${selected?.cacSeconds ?? 60} seconds while the router checks it.`)
    }
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    const res = await saveWifiRadio(settings, {
      radioId: radio.id,
      mode,
      channel,
      bandwidth: effectiveWidth,
      txPowerPreset: tx,
    })
    setBusy(false)
    if (res.ok) onSaved(res)
    else setError(res.error || 'The change was not saved.')
  }

  const renderModes = (strict: boolean) =>
    options
      .filter((o) => o.strict === strict)
      .map((o) => (
        <option key={o.name} value={o.name}>
          {modeLabel(o.name)}
        </option>
      ))

  return (
    <Dialog
      title={`${bandLabel(radio.band)} radio`}
      subtitle={affected.length > 0 ? `Applies to ${affected.join(', ')}` : undefined}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SECONDARY} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={PRIMARY} disabled={busy || (!radioChanged && !txChanged)} onClick={() => void save()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </button>
        </>
      }
    >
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
              aria-checked={tx === o.id}
              onClick={() => setTx(o.id)}
              className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${
                tx === o.id ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{TX_OPTIONS.find((o) => o.id === tx)?.hint}</span>
      </div>
      <Field
        label="Wi-Fi mode"
        hint={option?.strict || !radio.modeOptions ? undefined : `AX only is not offered: the router driver has no way to refuse ${radio.band === '5G' ? 'AC' : 'N'} devices.`}
      >
        <select className={SELECT} style={SELECT_ARROW} value={mode} onChange={(e) => setMode(e.target.value)}>
          {!option && <option value={mode}>{modeLabel(mode)}</option>}
          <optgroup label="Mixed">{renderModes(false)}</optgroup>
          {options.some((o) => o.strict) && <optgroup label="Refuse older devices">{renderModes(true)}</optgroup>}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Channel">
          <select
            className={SELECT}
            style={SELECT_ARROW}
            value={String(channel)}
            onChange={(e) => setChannel(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
          >
            <option value="auto">Auto</option>
            {radio.channel !== 'auto' && !radio.allowedChannels.some((c) => c.channel === radio.channel) && (
              <option value={radio.channel}>{radio.channel}</option>
            )}
            {radio.allowedChannels.map((c) => (
              <option key={c.channel} value={c.channel}>
                {c.channel}
                {c.dfs ? ' (DFS)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Channel width">
          <select className={SELECT} style={SELECT_ARROW} value={effectiveWidth} onChange={(e) => setWidth(e.target.value as WifiChannelWidth)}>
            {widths.map((w) => (
              <option key={w} value={w}>
                {w === 'auto' ? 'Auto' : `${w} MHz`}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Impact notes={notes} />
      <FormError text={error} />
    </Dialog>
  )
}

const NetworkRow: React.FC<{
  item: NetworkItem
  data: WifiOverviewResponse
  locked: boolean
  onToggle: () => void
  onEdit: () => void
  onShare: () => void
}> = ({ item, data, locked, onToggle, onEdit, onShare }) => {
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

  const details = [formatWifiEncryptionLabel(main.encryption)]
  if (main.hidden) details.push('hidden')
  if (minutesLeft !== null && main.enabled) details.push(`off in ${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m`)

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          main.enabled ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : 'bg-slate-500/10 text-slate-400'
        }`}
      >
        {main.enabled ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className={`truncate text-sm font-semibold ${main.enabled ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
            {main.ssid}
          </h4>
          {guest && <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300">Guest</span>}
          {main.vlanId && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                main.enabled && !main.vlanActive
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-teal-500/15 text-teal-800 dark:text-teal-200'
              }`}
            >
              VLAN {main.vlanId}
              {main.enabled && !main.vlanActive ? ' not active' : ''}
            </span>
          )}
          {guest?.enabled && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                guest.isolationActive
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              {guest.isolationActive ? <ShieldCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {guest.isolationActive ? 'Isolated from LAN' : 'Isolation not active'}
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{details.join(', ')}</p>
      </div>
      <div className="flex w-full items-center gap-3 sm:w-auto sm:gap-4">
        <div className="flex gap-1 sm:w-32">
          {item.bands.map((b) => (
            <span
              key={b}
              className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300"
            >
              {bandLabel(b)}
            </span>
          ))}
        </div>
        <span
          className="flex w-10 items-center gap-1.5 text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200"
          title="Connected devices"
        >
          <Users className="h-4 w-4 text-slate-400" />
          {main.enabled ? item.clientCount : 0}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className={ICON} disabled={!main.enabled} aria-label={`Share ${main.ssid} as QR`} title="Share QR" onClick={onShare}>
            <QrCode className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className={ICON} disabled={locked} aria-label={`Edit ${main.ssid}`} title="Edit" onClick={onEdit}>
            <Pencil className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={main.enabled}
            aria-label={`${main.ssid} on`}
            disabled={locked}
            onClick={onToggle}
            className={`relative ml-2 h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
              main.enabled ? 'bg-sky-600' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${main.enabled ? 'left-5' : 'left-1'}`} />
          </button>
        </div>
      </div>
    </li>
  )
}

const RadioRow: React.FC<{ radio: WifiRadioInfo; locked: boolean; onEdit: () => void }> = ({ radio, locked, onEdit }) => {
  const facts: [string, string][] = [
    ['Channel', `${radio.activeChannel ?? radio.channel}${radio.channel === 'auto' ? ' (auto)' : ''}`],
    ['Width', radio.activeBandwidthMhz ? `${radio.activeBandwidthMhz} MHz` : 'Unknown'],
    ['Signal', TX_OPTIONS.find((o) => o.id === radio.txPowerPreset)?.label ?? 'Unknown'],
    ['Mode', modeLabel(radio.mode).replace(' (all devices)', '')],
  ]
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
      <div className="w-24 shrink-0">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{bandLabel(radio.band)}</h4>
        <p className={`text-xs ${radio.status === 'up' ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}`}>
          {radio.status === 'up' ? 'On air' : 'Off'}
        </p>
      </div>
      <dl className="order-last grid w-full grid-cols-2 gap-x-6 gap-y-2 sm:order-none sm:w-auto sm:flex-1 sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{k}</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">{v}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        className={`${SECONDARY} ml-auto`}
        disabled={locked}
        aria-label={`${bandLabel(radio.band)} radio settings`}
        onClick={onEdit}
      >
        <SlidersHorizontal className="h-4 w-4" />
        Settings
      </button>
    </li>
  )
}

export const WifiGuestView: React.FC<{ settings: DashboardSettings }> = ({ settings }) => {
  const [data, setData] = useState<WifiOverviewResponse | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [review, setReview] = useState<Review | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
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
  const closeEditor = useCallback(() => setEditor(null), [])
  const closeReview = useCallback(() => setReview(null), [])

  const runReview = async () => {
    if (!review) return
    setBusy(true)
    const res = await review.run()
    setBusy(false)
    setReview(null)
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
    setEditor(null)
    setNotice(res.requiresConfirm ? null : { ok: true, text: 'Saved.' })
    void load()
  }

  const askDelete = (item: NetworkItem) => {
    const { slot } = item
    if (!data || slot === undefined) return
    setEditor(null)
    setReview({
      title: `Delete ${item.main.ssid}?`,
      action: 'Delete network',
      danger: true,
      notes: [
        `Devices that use ${item.main.ssid} can no longer connect.`,
        ...(item.main.enabled ? restartNotes(data) : []),
      ],
      run: () => deleteWifiNetwork(settings, slot),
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

      <section className="glass-panel overflow-hidden rounded-3xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-4 py-4 dark:border-white/10 sm:px-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Networks</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {extra
                ? extra.free > 0
                  ? `You can add ${extra.free} more`
                  : `All ${extra.max} extra networks are in use`
                : 'Adding networks needs a newer dashboard backend on the router'}
            </p>
          </div>
          <button
            type="button"
            className={PRIMARY}
            disabled={locked || !extra || extra.free === 0}
            onClick={() => setEditor({ type: 'network', item: null })}
          >
            <Plus className="h-4 w-4" />
            Add network
          </button>
        </header>
        <ul className="divide-y divide-slate-200/70 dark:divide-white/10">
          {networks.map((item) => (
            <NetworkRow
              key={item.id}
              item={item}
              data={data}
              locked={locked}
              onToggle={() => setReview(toggleNetwork(settings, data, item))}
              onEdit={() => setEditor({ type: 'network', item })}
              onShare={() => setShare(shareTarget(item.main))}
            />
          ))}
        </ul>
      </section>

      <section className="glass-panel overflow-hidden rounded-3xl">
        <header className="border-b border-slate-200/70 px-4 py-4 dark:border-white/10 sm:px-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Radios</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Shared by every network on the band. Country {data.radios[0]?.country ?? 'unknown'}, band steering{' '}
            {data.radios.some((r) => r.bandSteeringEnabled) ? 'on' : 'off'}.
          </p>
        </header>
        <ul className="divide-y divide-slate-200/70 dark:divide-white/10">
          {data.radios.map((radio) => (
            <RadioRow key={radio.id} radio={radio} locked={locked} onEdit={() => setEditor({ type: 'radio', radio })} />
          ))}
        </ul>
      </section>

      {editor?.type === 'network' && !isPending && <NetworkEditor {...editorProps} item={editor.item} />}
      {editor?.type === 'radio' && !isPending && <RadioEditor {...editorProps} radio={editor.radio} />}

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
        </Dialog>
      )}

      <WifiQrModal open={share !== null} target={share} onClose={closeShare} onRevealPassword={reveal} />
    </div>
  )
}
