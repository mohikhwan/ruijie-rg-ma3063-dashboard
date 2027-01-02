import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  ImageDown,
  Lock,
  QrCode,
  RefreshCw,
  Shield,
  Wifi,
  X,
} from 'lucide-react'
import type { WifiQrTarget } from '../types/dashboard'
import {
  DEFAULT_QUIET_ZONE,
  QrCapacityError,
  buildQrPathData,
  downloadWifiQrPng,
  downloadWifiQrSvg,
  encodeWifiQr,
  formatWifiEncryptionLabel,
  formatWifiQrBandLabel,
  resolveWifiQrSecurity,
} from '../utils/wifiQr'

interface WifiQrModalProps {
  open: boolean
  target: WifiQrTarget | null
  onClose: () => void
  onRevealPassword?: (
    sectionId: string
  ) => Promise<{ ok: boolean; key?: string; unsupported?: boolean; error?: string }>
}

async function copyTextSafely(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return true
    } catch {
      // Fall through to legacy copy path for non-HTTPS LAN access
    }
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  } catch {
    return false
  }
}

export const WifiQrModal: React.FC<WifiQrModalProps> = ({
  open,
  target,
  onClose,
  onRevealPassword,
}) => {
  // Password is kept strictly in ephemeral component state and cleared on close/unmount
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [loadingKey, setLoadingKey] = useState(false)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [copied, setCopied] = useState(false)
  const [downloadNotice, setDownloadNotice] = useState<'svg' | 'png' | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)

  const needsPassword = Boolean(
    target &&
      target.hasPassword &&
      resolveWifiQrSecurity(target.encryption, target.password ?? '__present__') !== 'nopass'
  )

  useEffect(() => {
    if (!open || !target) {
      setTempPassword(null)
      setShowPassword(false)
      setKeyError(null)
      setLoadingKey(false)
      setCopied(false)
      setDownloadNotice(null)
      return
    }

    if (!needsPassword) {
      setTempPassword('')
      setKeyError(null)
      setLoadingKey(false)
      return
    }

    if (typeof target.password === 'string' && target.password.length > 0) {
      setTempPassword(target.password)
      setKeyError(null)
      setLoadingKey(false)
      return
    }

    if (!onRevealPassword || !target.sectionId) {
      setTempPassword(null)
      setKeyError('Wi-Fi credentials are unavailable on this router backend.')
      setLoadingKey(false)
      return
    }

    let cancelled = false
    setLoadingKey(true)
    setKeyError(null)
    setTempPassword(null)

    void onRevealPassword(target.sectionId).then((res) => {
      if (cancelled) return
      setLoadingKey(false)
      if (res.ok && typeof res.key === 'string') {
        setTempPassword(res.key)
      } else {
        setKeyError(res.error || 'Unable to load Wi-Fi password from router.')
      }
    })

    return () => {
      cancelled = true
      setTempPassword(null)
    }
  }, [open, target, needsPassword, onRevealPassword, retryNonce])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const encoded = useMemo(() => {
    if (!open || !target) return { qr: null, pathData: '', totalViewBox: 0, error: null as string | null }
    if (needsPassword && tempPassword === null) {
      return { qr: null, pathData: '', totalViewBox: 0, error: null as string | null }
    }
    try {
      const { qr } = encodeWifiQr({
        ssid: target.ssid,
        password: needsPassword ? (tempPassword ?? '') : undefined,
        encryption: target.encryption,
        hidden: target.hidden,
      })
      return {
        qr,
        pathData: buildQrPathData(qr.modules, DEFAULT_QUIET_ZONE),
        totalViewBox: qr.size + DEFAULT_QUIET_ZONE * 2,
        error: null as string | null,
      }
    } catch (err) {
      const message =
        err instanceof QrCapacityError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to generate Wi-Fi QR code.'
      return { qr: null, pathData: '', totalViewBox: 0, error: message }
    }
  }, [open, target, needsPassword, tempPassword])

  if (!open || !target) return null

  const secLabel = formatWifiEncryptionLabel(target.encryption)
  const isGuest = target.role === 'guest'
  const bandBadgeLabel = formatWifiQrBandLabel(target)
  const isDualBand = Boolean(target.bands && target.bands.length > 1)
  const cardMeta = {
    ssid: target.ssid,
    band: target.band,
    bands: target.bands,
    role: target.role,
    encryption: target.encryption,
    hidden: target.hidden,
  }

  const handleCopyPassword = async () => {
    if (!tempPassword) return
    const ok = await copyTextSafely(tempPassword)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleDownloadSvg = () => {
    if (!encoded.qr) return
    downloadWifiQrSvg(encoded.qr, cardMeta)
    setDownloadNotice('svg')
    setTimeout(() => setDownloadNotice((prev) => (prev === 'svg' ? null : prev)), 2000)
  }

  const handleDownloadPng = async () => {
    if (!encoded.qr) return
    const ok = await downloadWifiQrPng(encoded.qr, cardMeta)
    if (ok) {
      setDownloadNotice('png')
      setTimeout(() => setDownloadNotice((prev) => (prev === 'png' ? null : prev)), 2000)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wifi-qr-modal-title"
      onClick={onClose}
    >
      <div
        className="glass-panel-strong relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                isGuest
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              }`}
            >
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="wifi-qr-modal-title"
                className="truncate text-base font-semibold text-slate-900 dark:text-white"
              >
                {target.ssid}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${
                    isGuest
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : isDualBand
                        ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                        : target.band === '5G'
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <Wifi className="h-3 w-3" />
                  {bandBadgeLabel || (target.band === '5G' ? '5 GHz' : '2.4 GHz')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 text-slate-600 dark:bg-white/10 dark:text-slate-300">
                  <Shield className="h-3 w-3" />
                  {secLabel}
                </span>
                {target.hidden && (
                  <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-violet-700 dark:text-violet-300">
                    Hidden SSID
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Wi-Fi QR modal"
            className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* High-contrast white QR stage (always pure white with 4-module quiet zone for Dark & Light mode scanning) */}
        <div className="mt-5 flex flex-col items-center">
          <div className="w-full max-w-[260px] rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-slate-900/10 dark:ring-white/20">
            {loadingKey ? (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 text-slate-500">
                <RefreshCw className="h-5 w-5 animate-spin text-sky-500" />
                <span className="text-xs font-medium">Loading Wi-Fi QR...</span>
              </div>
            ) : keyError || encoded.error ? (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-2.5 rounded-xl bg-rose-50 p-4 text-center text-rose-700">
                <AlertCircle className="h-6 w-6 shrink-0" />
                <p className="text-xs font-medium leading-relaxed">{keyError || encoded.error}</p>
                {keyError && onRevealPassword && target.sectionId && (
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            ) : encoded.qr ? (
              <svg
                viewBox={`0 0 ${encoded.totalViewBox} ${encoded.totalViewBox}`}
                role="img"
                aria-label={`Wi-Fi QR code for ${target.ssid}`}
                shapeRendering="crispEdges"
                className="block aspect-square w-full"
              >
                <rect
                  width={encoded.totalViewBox}
                  height={encoded.totalViewBox}
                  fill="#ffffff"
                />
                <path fill="#000000" d={encoded.pathData} />
              </svg>
            ) : null}
          </div>

          <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
            Point your iOS or Android camera at the code above to join{' '}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">{target.ssid}</strong>.
          </p>
        </div>

        {/* Password Box (ephemeral state only) */}
        {needsPassword ? (
          <div className="glass-inset mt-4 rounded-2xl p-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                <Lock className="h-3 w-3" />
                Wi-Fi Password
              </span>
              {tempPassword && (
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400"
                >
                  {showPassword ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="font-mono-tabular min-w-0 flex-1 truncate rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-medium text-slate-800 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-100">
                {loadingKey
                  ? 'Loading...'
                  : tempPassword
                    ? showPassword
                      ? tempPassword
                      : '••••••••••••'
                    : 'Unavailable'}
              </div>
              <button
                type="button"
                disabled={!tempPassword}
                onClick={() => void handleCopyPassword()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : (
          <div className="glass-inset mt-4 flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium">Open network (no password required)</span>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
              nopass
            </span>
          </div>
        )}

        {/* Export Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!encoded.qr}
            onClick={handleDownloadSvg}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/85 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-400/60 hover:text-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:border-sky-400/40 dark:hover:text-sky-300"
          >
            {downloadNotice === 'svg' ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <FileCode2 className="h-3.5 w-3.5" />
            )}
            {downloadNotice === 'svg' ? 'SVG Saved' : 'Download SVG'}
          </button>

          <button
            type="button"
            disabled={!encoded.qr}
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
          >
            {downloadNotice === 'png' ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <ImageDown className="h-3.5 w-3.5" />
            )}
            {downloadNotice === 'png' ? 'PNG Saved' : 'Download PNG'}
          </button>
        </div>

        {/* Subtle footer note */}
        <div className="mt-3 flex items-center justify-between text-[10.5px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Download className="h-3 w-3" />
            Card downloads exclude password text
          </span>
          {encoded.qr && (
            <span className="font-mono-tabular">
              QR v{encoded.qr.version} · {encoded.qr.size}×{encoded.qr.size}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
