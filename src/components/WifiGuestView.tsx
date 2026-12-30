import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Pencil,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import type {
  DashboardSettings,
  SaveWifiRadioPayload,
  SaveWifiSsidPayload,
  SetGuestWifiPayload,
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
  fetchWifiOverview,
  revealWifiKey,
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
const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200'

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
          className={FIELD}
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

interface Review {
  title: string
  notes: string[]
  run: () => Promise<{ ok: boolean; requiresConfirm?: boolean; error?: string }>
}

interface CardProps {
  data: WifiOverviewResponse
  locked: boolean
  onReview: (review: Review) => void
  onReveal: (sectionId: string) => Promise<string | null>
  onShare: (target: WifiQrTarget) => void
  settings: DashboardSettings
}

function shareTarget(s: WifiSsidInfo): WifiQrTarget {
  return {
    sectionId: s.sectionId,
    ssid: s.ssid,
    band: s.band,
    role: s.role,
    encryption: s.encryption,
    hidden: s.hidden,
    hasPassword: s.hasPassword,
  }
}

function reconnectNote(data: WifiOverviewResponse): string[] {
  const notes = ['Every Wi-Fi device, on both bands, disconnects for about 10 to 20 seconds. Wired devices and the internet connection stay up.']
  if (data.adminConnection?.type === 'wifi') {
    notes.push('You are connected over Wi-Fi. Reconnect afterwards and confirm the change here, or it is undone automatically.')
  }
  return notes
}

const RadioCard: React.FC<CardProps & { radio: WifiRadioInfo; network: WifiSsidInfo }> = ({
  data,
  radio,
  network,
  locked,
  onReview,
  onReveal,
  onShare,
  settings,
}) => {
  const [panel, setPanel] = useState<'none' | 'network' | 'radio'>('none')
  const [creds, setCreds] = useState<Credentials>({ ssid: '', encryption: 'psk2', key: '', hidden: false })
  const [enabled, setEnabled] = useState(true)
  const [mode, setMode] = useState(radio.mode)
  const [channel, setChannel] = useState<number | 'auto'>(radio.channel)
  const [width, setWidth] = useState<WifiChannelWidth>(radio.bandwidth)
  const [tx, setTx] = useState<WifiTxPowerPreset>(radio.txPowerPreset)

  const open = (next: 'network' | 'radio') => {
    setCreds({ ssid: network.ssid, encryption: network.encryption, key: '', hidden: network.hidden })
    setEnabled(network.enabled)
    setMode(radio.mode)
    setChannel(radio.channel)
    setWidth(radio.bandwidth)
    setTx(radio.txPowerPreset)
    setPanel(panel === next ? 'none' : next)
  }

  const selected = radio.allowedChannels.find((c) => c.channel === channel)
  const modeLimit = radio.band === '5G' ? (mode === 'a/n' ? 40 : 80) : mode === 'b/g' ? 20 : 40
  const maxWidth = Math.min(modeLimit, selected?.maxWidthMhz ?? modeLimit)
  const widths = (radio.supportedBandwidths ?? ['auto', '20']).filter((w) => w === 'auto' || Number(w) <= maxWidth)
  const effectiveWidth = widths.includes(width) ? width : 'auto'
  const affected = data.ssids.filter((s) => radio.ssidIds.includes(s.sectionId) && s.enabled).map((s) => s.ssid)
  const usesDfs = Boolean(selected?.dfs) && radio.channel !== channel

  const networkInvalid =
    ssidError(creds.ssid) !== null ||
    (creds.encryption !== 'none' && passwordError(creds.key, !network.hasPassword) !== null)
  const networkChanged =
    creds.ssid !== network.ssid ||
    creds.encryption !== network.encryption ||
    creds.key !== '' ||
    creds.hidden !== network.hidden ||
    enabled !== network.enabled
  const radioChanged = mode !== radio.mode || channel !== radio.channel || effectiveWidth !== radio.bandwidth
  const txChanged = tx !== radio.txPowerPreset

  const reviewNetwork = () => {
    const notes = reconnectNote(data)
    if (creds.ssid !== network.ssid || creds.key || creds.encryption !== network.encryption) {
      notes.push('Devices have to join again if the name, password or security changed. That includes cameras and smart home devices.')
    }
    if (!enabled && network.enabled) notes.push(`The ${bandLabel(radio.band)} network will be switched off.`)
    const payload: SaveWifiSsidPayload = {
      sectionId: network.sectionId,
      ssid: creds.ssid,
      encryption: creds.encryption,
      key: creds.encryption !== 'none' && creds.key ? creds.key : undefined,
      hidden: creds.hidden,
      enabled,
    }
    onReview({ title: `Update ${bandLabel(radio.band)} network?`, notes, run: () => saveWifiSsid(settings, payload) })
    setPanel('none')
  }

  const reviewRadio = () => {
    const notes = radioChanged ? reconnectNote(data) : ['Signal strength changes right away without disconnecting devices.']
    if (radioChanged && affected.length > 0) notes.push(`These settings apply to: ${affected.join(', ')}.`)
    if (mode !== radio.mode && mode !== radio.supportedModes[0]) {
      notes.push(`Newer devices will run slower in ${mode} mode.`)
    }
    if (usesDfs) {
      notes.push(
        `Channel ${channel} is shared with radar. The router listens for ${selected?.cacSeconds ?? 60} seconds before 5 GHz comes back, and may move to another channel later.`
      )
    }
    const payload: SaveWifiRadioPayload = {
      radioId: radio.id,
      mode,
      channel,
      bandwidth: effectiveWidth,
      txPowerPreset: tx,
    }
    onReview({ title: `Update ${bandLabel(radio.band)} radio?`, notes, run: () => saveWifiRadio(settings, payload) })
    setPanel('none')
  }

  const up = radio.status === 'up' && network.enabled
  return (
    <section className="glass-panel rounded-3xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{bandLabel(radio.band)}</p>
          <h3 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{network.ssid}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {formatWifiEncryptionLabel(network.encryption)}
            {network.hidden ? ', hidden' : ''}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ${
            up ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
          }`}
        >
          {up ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {up ? 'Up' : 'Disabled'}
        </span>
      </div>

      <dl className="glass-inset mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl p-3.5 text-sm sm:grid-cols-3">
        {[
          ['Clients', String(network.clientCount)],
          ['Channel', `${radio.activeChannel ?? radio.channel}${radio.channel === 'auto' ? ' (auto)' : ''}`],
          ['Width', radio.activeBandwidthMhz ? `${radio.activeBandwidthMhz} MHz` : 'Unknown'],
          ['Mode', radio.mode],
          ['Signal', `${TX_OPTIONS.find((o) => o.id === radio.txPowerPreset)?.label} ${radio.txPowerDbm ?? '?'} dBm`],
          ['Interface', `${network.ifname ?? '?'}, ${radio.country ?? '?'}`],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{k}</dt>
            <dd className="font-mono-tabular truncate font-semibold text-slate-800 dark:text-slate-100">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={PRIMARY} onClick={() => onShare(shareTarget(network))}>
          <QrCode className="h-4 w-4" />
          Share QR
        </button>
        <button type="button" className={SECONDARY} disabled={locked} aria-expanded={panel === 'network'} onClick={() => open('network')}>
          <Pencil className="h-4 w-4" />
          Edit network
        </button>
        <button type="button" className={SECONDARY} disabled={locked} aria-expanded={panel === 'radio'} onClick={() => open('radio')}>
          <SlidersHorizontal className="h-4 w-4" />
          Radio settings
        </button>
      </div>

      {panel === 'network' && !locked && (
        <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <CredentialFields
            value={creds}
            onChange={setCreds}
            current={network.encryption}
            hasPassword={network.hasPassword}
            onReveal={() => onReveal(network.sectionId)}
          />
          <Toggle label="Network on" checked={enabled} onChange={setEnabled} />
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY} onClick={() => setPanel('none')}>
              Cancel
            </button>
            <button type="button" className={PRIMARY} disabled={networkInvalid || !networkChanged} onClick={reviewNetwork}>
              Review changes
            </button>
          </div>
        </div>
      )}

      {panel === 'radio' && !locked && (
        <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Signal strength</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]" role="radiogroup" aria-label="Signal strength">
              {TX_OPTIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={tx === o.id}
                  onClick={() => setTx(o.id)}
                  className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${
                    tx === o.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              {TX_OPTIONS.find((o) => o.id === tx)?.hint}
            </span>
          </div>
          <Field label="Wi-Fi mode">
            <select className={FIELD} value={mode} onChange={(e) => setMode(e.target.value)}>
              {!radio.supportedModes.includes(radio.mode) && <option value={radio.mode}>{radio.mode}</option>}
              {radio.supportedModes.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Channel">
              <select
                className={FIELD}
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
              <select className={FIELD} value={effectiveWidth} onChange={(e) => setWidth(e.target.value as WifiChannelWidth)}>
                {widths.map((w) => (
                  <option key={w} value={w}>
                    {w === 'auto' ? 'Auto' : `${w} MHz`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {usesDfs && (
            <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              DFS channel: 5 GHz stays off for about {selected?.cacSeconds ?? 60} seconds while the router checks for radar.
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Applies to every network on this radio{affected.length > 0 ? `: ${affected.join(', ')}` : ''}. Country code {radio.country ?? '?'} is
            set by the firmware.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY} onClick={() => setPanel('none')}>
              Cancel
            </button>
            <button type="button" className={PRIMARY} disabled={!radioChanged && !txChanged} onClick={reviewRadio}>
              Review changes
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

const GuestCard: React.FC<CardProps> = ({ data, locked, onReview, onReveal, onShare, settings }) => {
  const guest = data.guest
  const info = data.ssids.find((s) => s.role === 'guest')
  const [editing, setEditing] = useState(false)
  const [creds, setCreds] = useState<Credentials>({ ssid: '', encryption: 'psk2', key: '', hidden: false })
  const [hours, setHours] = useState(guest.durationHours)
  const [cap, setCap] = useState(guest.bandwidthCapKbps ?? 0)
  const [now, setNow] = useState(() => Date.now() / 1000)

  useEffect(() => {
    if (!guest.expiresAt) return
    const timer = setInterval(() => setNow(Date.now() / 1000), 30000)
    return () => clearInterval(timer)
  }, [guest.expiresAt])

  const open = () => {
    setCreds({
      ssid: guest.ssid,
      encryption: guest.encryption === 'psk-mixed' ? 'psk2' : guest.encryption,
      key: '',
      hidden: info?.hidden ?? false,
    })
    setHours(guest.durationHours)
    setCap(guest.bandwidthCapKbps ?? 0)
    setEditing(!editing)
  }

  const submit = (enabled: boolean, fromForm: boolean) => {
    const payload: SetGuestWifiPayload = {
      enabled,
      ssid: fromForm ? creds.ssid : guest.ssid,
      encryption: fromForm ? creds.encryption : guest.encryption,
      key: fromForm && creds.key ? creds.key : undefined,
      hidden: fromForm ? creds.hidden : info?.hidden,
      isolate: true,
      durationHours: fromForm ? hours : guest.durationHours,
      bandwidthCapKbps: fromForm ? cap : (guest.bandwidthCapKbps ?? 0),
    }
    const notes = enabled
      ? [
          'If the router has to restart Wi-Fi, all Wi-Fi devices disconnect for about 10 to 20 seconds.',
          'Guests get internet only. Your LAN devices and the router admin pages stay blocked.',
        ]
      : ['Guest devices are disconnected. Your other networks are not affected.']
    if (enabled && data.adminConnection?.type === 'wifi') {
      notes.push('You are connected over Wi-Fi. If asked to confirm afterwards, do so or the change is undone.')
    }
    if (enabled && payload.bandwidthCapKbps) {
      notes.push('A speed limit turns off hardware acceleration, which can lower top speeds for the whole network.')
    }
    onReview({
      title: enabled ? (guest.enabled ? 'Update Guest Wi-Fi?' : 'Turn on Guest Wi-Fi?') : 'Turn off Guest Wi-Fi?',
      notes,
      run: () => setGuestWifi(settings, payload),
    })
    setEditing(false)
  }

  if (!info || guest.supported === false) return null
  const invalid =
    ssidError(creds.ssid) !== null || (creds.encryption !== 'none' && passwordError(creds.key, !guest.hasPassword) !== null)
  const left = guest.expiresAt ? Math.max(0, guest.expiresAt - now) : null

  return (
    <section className="glass-panel rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Guest Wi-Fi, 2.4 GHz</p>
          <h3 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{guest.ssid}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {!guest.enabled
              ? 'Off'
              : left === null
                ? 'On until you turn it off'
                : `Turns off in ${Math.floor(left / 3600)}h ${Math.ceil((left % 3600) / 60)}m`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {guest.enabled && (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900/[0.06] px-2 py-1 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                <Users className="h-3.5 w-3.5" />
                {info.clientCount}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold ${
                  guest.isolationActive
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {guest.isolationActive ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                {guest.isolationActive ? 'Isolated from LAN' : 'Isolation not active'}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={guest.enabled ? SECONDARY : PRIMARY}
          disabled={locked}
          onClick={() => (guest.enabled ? submit(false, false) : open())}
        >
          {guest.enabled ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
          {guest.enabled ? 'Turn off' : 'Turn on'}
        </button>
        {guest.enabled && (
          <>
            <button type="button" className={PRIMARY} onClick={() => onShare(shareTarget(info))}>
              <QrCode className="h-4 w-4" />
              Share QR
            </button>
            <button type="button" className={SECONDARY} disabled={locked} aria-expanded={editing} onClick={open}>
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          </>
        )}
      </div>

      {editing && !locked && (
        <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <CredentialFields
            value={creds}
            onChange={setCreds}
            current="psk2"
            hasPassword={guest.hasPassword}
            onReveal={() => onReveal(info.sectionId)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Turn off after">
              <select className={FIELD} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {DURATIONS.map((d) => (
                  <option key={d.hours} value={d.hours}>
                    {d.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Speed limit (all guests)">
              <select className={FIELD} value={cap} onChange={(e) => setCap(Number(e.target.value))}>
                {!SPEED_CAPS.some((c) => c.kbps === cap) && <option value={cap}>{cap} Kbps</option>}
                {SPEED_CAPS.map((c) => (
                  <option key={c.kbps} value={c.kbps}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={SECONDARY} onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="button" className={PRIMARY} disabled={invalid} onClick={() => submit(true, true)}>
              {guest.enabled ? 'Review changes' : 'Review and turn on'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export const WifiGuestView: React.FC<{ settings: DashboardSettings }> = ({ settings }) => {
  const [data, setData] = useState<WifiOverviewResponse | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const [review, setReview] = useState<Review | null>(null)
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
  const common = { data, locked, settings, onReview: setReview, onReveal: revealForForm, onShare: setShare }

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

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data.radios.map((radio) => {
          const network = data.ssids.find((s) => s.radioId === radio.id && s.role === 'primary')
          return network ? <RadioCard key={radio.id} {...common} radio={radio} network={network} /> : null
        })}
      </div>
      <GuestCard {...common} />
      <p className="flex items-center gap-1.5 px-1 text-xs text-slate-500 dark:text-slate-400">
        <Lock className="h-3.5 w-3.5" />
        Band steering is {data.radios.some((r) => r.bandSteeringEnabled) ? 'on' : 'off'} in the router firmware.
      </p>

      {review && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wifi-review-title"
        >
          <div className="glass-panel-strong w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-6">
            <h3 id="wifi-review-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {review.title}
            </h3>
            <ul className="mt-3 list-disc space-y-2 pl-4 text-sm text-slate-600 dark:text-slate-300">
              {review.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={SECONDARY} disabled={busy} onClick={() => setReview(null)}>
                Cancel
              </button>
              <button type="button" className={PRIMARY} disabled={busy} onClick={() => void runReview()}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      <WifiQrModal open={share !== null} target={share} onClose={closeShare} onRevealPassword={reveal} />
    </div>
  )
}
