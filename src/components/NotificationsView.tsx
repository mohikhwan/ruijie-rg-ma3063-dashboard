import React, { useEffect, useRef, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  MessageSquareCode,
  RotateCcw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react'
import type {
  AlertConfig,
  AlertTemplateConfig,
  AlertTemplateKey,
  DashboardSettings,
} from '../types/dashboard'
import {
  DEFAULT_ALERT_CONFIG,
  fetchAlertConfig,
  saveAlertConfig,
  sendTestAlert,
} from '../services/api'
import {
  ALERT_TEMPLATE_CATEGORIES,
  ALERT_TEMPLATE_DEFINITIONS,
  RECOVERY_TEMPLATE_KEYS,
  buildDefaultTemplates,
  hydrateAlertTemplates,
  renderPreviewLines,
  type AlertTemplateCategory,
  type PreviewToken,
} from '../utils/alertTemplates'

interface NotificationsViewProps {
  settings: DashboardSettings
}

const KIND_BADGE: Record<string, string> = {
  alert: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  recovery: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  info: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  layout: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
}

function renderTokens(tokens: PreviewToken[]) {
  return tokens.map((tok, i) => {
    if (tok.type === 'bold') {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-white">
          {tok.content}
        </strong>
      )
    }
    if (tok.type === 'italic') {
      return (
        <em key={i} className="italic text-slate-600 dark:text-slate-300">
          {tok.content}
        </em>
      )
    }
    if (tok.type === 'code') {
      return (
        <code
          key={i}
          className="font-mono-tabular rounded bg-slate-900/[0.08] px-1 py-0.5 text-[11px] text-sky-700 dark:bg-white/10 dark:text-sky-300"
        >
          {tok.content}
        </code>
      )
    }
    return <React.Fragment key={i}>{tok.content}</React.Fragment>
  })
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ settings }) => {
  const [alertCfg, setAlertCfg] = useState<AlertConfig>(DEFAULT_ALERT_CONFIG)
  const [savingAlerts, setSavingAlerts] = useState(false)
  const [testingAlert, setTestingAlert] = useState(false)
  const [testingKey, setTestingKey] = useState<AlertTemplateKey | null>(null)
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null)
  const [activeCategory, setActiveCategory] = useState<AlertTemplateCategory | 'all'>('all')
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({
    header: true,
    server_offline: true,
    server_online: true,
  })
  const textareaRefs = useRef<Partial<Record<AlertTemplateKey, HTMLTextAreaElement | null>>>({})

  useEffect(() => {
    void fetchAlertConfig(settings).then(setAlertCfg)
  }, [settings])

  const templates = hydrateAlertTemplates(alertCfg)

  const syncLegacyFlags = (
    nextTemplates: Record<AlertTemplateKey, AlertTemplateConfig>,
    base: AlertConfig
  ): AlertConfig => ({
    ...base,
    notifyOfflineServers: nextTemplates.server_offline.enabled || nextTemplates.server_online.enabled,
    notifyOfflineCameras: nextTemplates.camera_offline.enabled || nextTemplates.camera_online.enabled,
    notifyWanDown:
      nextTemplates.wan_down.enabled ||
      nextTemplates.wan_up.enabled ||
      nextTemplates.wan_ip_changed.enabled,
    notifyNewDevice: nextTemplates.unknown_device_joined.enabled,
    notifyIspDegraded: nextTemplates.isp_degraded.enabled || nextTemplates.isp_recovered.enabled,
    templates: nextTemplates,
  })

  const updateTemplate = (key: AlertTemplateKey, patch: Partial<AlertTemplateConfig>) => {
    const nextTemplates: Record<AlertTemplateKey, AlertTemplateConfig> = {
      ...templates,
      [key]: { ...templates[key], ...patch },
    }
    setAlertCfg((prev) => syncLegacyFlags(nextTemplates, prev))
  }

  const handleResetSingle = (key: AlertTemplateKey) => {
    const def = ALERT_TEMPLATE_DEFINITIONS.find((d) => d.key === key)
    if (!def) return
    updateTemplate(key, { enabled: def.defaultEnabled, body: def.defaultBody })
  }

  const handleResetAll = () => {
    const defaults = buildDefaultTemplates()
    setAlertCfg((prev) => syncLegacyFlags(defaults, prev))
    setAlertFeedback('All templates reset to defaults (click Save Notifications to apply).')
  }

  const handleBulkToggle = (mode: 'enable_all' | 'disable_recovery') => {
    const next = { ...templates }
    if (mode === 'enable_all') {
      for (const def of ALERT_TEMPLATE_DEFINITIONS) {
        next[def.key] = { ...next[def.key], enabled: true }
      }
    } else {
      for (const key of RECOVERY_TEMPLATE_KEYS) {
        next[key] = { ...next[key], enabled: false }
      }
    }
    setAlertCfg((prev) => syncLegacyFlags(next, prev))
  }

  const handleInsertVariable = (key: AlertTemplateKey, varName: string) => {
    const token = `{{${varName}}}`
    const el = textareaRefs.current[key]
    const current = templates[key].body
    if (!el) {
      updateTemplate(key, { body: `${current}${token}` })
      return
    }
    const start = el.selectionStart ?? current.length
    const end = el.selectionEnd ?? current.length
    const updated = `${current.slice(0, start)}${token}${current.slice(end)}`
    updateTemplate(key, { body: updated })
    requestAnimationFrame(() => {
      el.focus()
      const caret = start + token.length
      el.setSelectionRange(caret, caret)
    })
  }

  const handleSaveAlerts = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setSavingAlerts(true)
    setAlertFeedback(null)
    const payload = syncLegacyFlags(templates, alertCfg)
    const res = await saveAlertConfig(settings, payload)
    setAlertFeedback(
      res.ok
        ? payload.enabled
          ? 'Notifications & templates saved — 24/7 cron monitor active (every 5 min).'
          : 'Notifications & templates saved (cron monitor paused).'
        : 'Failed to save notification settings.'
    )
    setSavingAlerts(false)
  }

  const handleTestAlert = async (templateKey?: AlertTemplateKey) => {
    if (templateKey) {
      setTestingKey(templateKey)
    } else {
      setTestingAlert(true)
    }
    setAlertFeedback(null)
    const payload = syncLegacyFlags(templates, alertCfg)
    await saveAlertConfig(settings, payload)
    const res = await sendTestAlert(settings, templateKey)
    setAlertFeedback(
      res.ok
        ? templateKey
          ? `Sent "${templateKey}" test preview: ${res.message}`
          : `Test sent: ${res.message}`
        : `Error: ${res.message}`
    )
    setTestingAlert(false)
    setTestingKey(null)
  }

  const enabledTemplateCount = ALERT_TEMPLATE_DEFINITIONS.filter(
    (d) => templates[d.key].enabled
  ).length

  const visibleDefinitions = ALERT_TEMPLATE_DEFINITIONS.filter(
    (d) => activeCategory === 'all' || d.category === activeCategory
  )

  const parseMode = alertCfg.parseMode === 'plain' ? 'plain' : 'html'

  return (
    <div className="space-y-5">
      {/* Status Overview Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Monitor Status</span>
            <CheckCircle2
              className={`h-4 w-4 ${alertCfg.enabled ? 'text-emerald-500' : 'text-slate-400'}`}
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                alertCfg.enabled ? 'bg-emerald-500 animate-pulse-dot' : 'bg-slate-400'
              }`}
            />
            <span className="text-base font-semibold text-slate-900 dark:text-white">
              {alertCfg.enabled ? 'Active (24/7 Cron)' : 'Paused'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Runs natively on router even when browser is closed
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Delivery Channel</span>
            <Bell className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
            {alertCfg.provider === 'telegram'
              ? 'Telegram Bot'
              : alertCfg.provider === 'discord'
                ? 'Discord Webhook'
                : 'ntfy Push'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {alertCfg.provider === 'telegram' && alertCfg.telegramThreadId
              ? `Forum Topic #${alertCfg.telegramThreadId} · ${parseMode === 'html' ? 'Rich HTML' : 'Plain'}`
              : parseMode === 'html'
                ? 'Provider-aware rich formatting enabled'
                : 'Plain text formatting'}
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Templates</span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {enabledTemplateCount}
            </span>
            <span className="text-xs text-slate-400">
              / {ALERT_TEMPLATE_DEFINITIONS.length} enabled · every 5m
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Per-event triggers, live recovery metrics &amp; custom wording
          </p>
        </div>
      </div>

      {/* Main Webhook, Thresholds & Bot Settings Form */}
      <form onSubmit={handleSaveAlerts} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Telegram Bot &amp; Webhook Notifications
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Background Lua monitor (/usr/sbin/dashboard-alert-monitor) checking health every 5 minutes
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200">
            <input
              type="checkbox"
              checked={alertCfg.enabled}
              onChange={(e) => setAlertCfg({ ...alertCfg, enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-sky-600"
            />
            Enable 24/7 Monitor
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Provider</span>
            <select
              value={alertCfg.provider}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, provider: e.target.value as AlertConfig['provider'] })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
            >
              <option value="telegram">Telegram Bot</option>
              <option value="ntfy">ntfy.sh / Self-hosted ntfy</option>
              <option value="discord">Discord Webhook</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Message Formatting
            </span>
            <select
              value={parseMode}
              onChange={(e) =>
                setAlertCfg({
                  ...alertCfg,
                  parseMode: e.target.value as 'html' | 'plain',
                })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
            >
              <option value="html">Rich (Telegram HTML / Discord Embed / ntfy Tags)</option>
              <option value="plain">Plain Text (No markup tags)</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Mini Server Temp Alert (°C)
            </span>
            <input
              type="number"
              min={50}
              max={95}
              value={alertCfg.tempThresholdC}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, tempThresholdC: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Router Temp Alert (°C)
            </span>
            <input
              type="number"
              min={60}
              max={100}
              value={alertCfg.routerTempThresholdC}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, routerTempThresholdC: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              ISP Packet Loss Alert (%)
            </span>
            <input
              type="number"
              min={5}
              max={100}
              value={alertCfg.packetLossThreshold}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, packetLossThreshold: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              ISP High Latency Alert (ms)
            </span>
            <input
              type="number"
              min={30}
              max={1000}
              value={alertCfg.ispLatencyThresholdMs}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, ispLatencyThresholdMs: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          {alertCfg.provider === 'telegram' ? (
            <>
              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Telegram Bot Token
                </span>
                <input
                  type="password"
                  value={alertCfg.telegramBotToken}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramBotToken: e.target.value })
                  }
                  placeholder="123456:ABC-DEF..."
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Telegram Chat ID
                </span>
                <input
                  value={alertCfg.telegramChatId}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramChatId: e.target.value })
                  }
                  placeholder="-100123456789"
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Message Thread ID <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={alertCfg.telegramThreadId}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramThreadId: e.target.value })
                  }
                  placeholder="e.g. 42 (Forum Topic)"
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>
            </>
          ) : (
            <label className="block text-xs md:col-span-3">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {alertCfg.provider === 'discord' ? 'Discord Webhook URL' : 'ntfy Topic URL'}
              </span>
              <input
                value={alertCfg.webhookUrl}
                onChange={(e) => setAlertCfg({ ...alertCfg, webhookUrl: e.target.value })}
                placeholder={
                  alertCfg.provider === 'discord'
                    ? 'https://discord.com/api/webhooks/...'
                    : 'https://ntfy.sh/ruijie-homelab-alerts'
                }
                className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
              />
            </label>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {alertFeedback || 'Deduplicated: alerts once on trigger and once on recovery with live metrics.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testingAlert || testingKey !== null}
              onClick={() => void handleTestAlert()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Send className="h-3.5 w-3.5" />
              {testingAlert ? 'Sending...' : 'Send Test'}
            </button>
            <button
              type="submit"
              disabled={savingAlerts}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-500"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAlerts ? 'Saving...' : 'Save Notifications'}
            </button>
          </div>
        </div>
      </form>

      {/* Bot Message Template Manager */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <MessageSquareCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Bot Message Templates
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toggle individual alerts On/Off and customize wording with{' '}
                <code className="font-mono-tabular text-sky-600 dark:text-sky-400">
                  {'{{variable}}'}
                </code>{' '}
                placeholders &amp; HTML tags (<code className="font-mono-tabular">&lt;b&gt;</code>,{' '}
                <code className="font-mono-tabular">&lt;code&gt;</code>)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleBulkToggle('enable_all')}
              className="rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={() => handleBulkToggle('disable_recovery')}
              className="rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-amber-400/50 hover:text-amber-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
            >
              Mute Recovery
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-rose-400/50 hover:text-rose-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset All
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-4 flex flex-wrap items-center gap-1 rounded-2xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
          {ALERT_TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                activeCategory === cat.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Template Cards */}
        <div className="mt-4 space-y-3">
          {visibleDefinitions.map((def) => {
            const tpl = templates[def.key]
            const isExpanded = Boolean(expandedKeys[def.key])
            const previewLines = renderPreviewLines(tpl.body, parseMode)
            const isTestingThis = testingKey === def.key

            return (
              <div
                key={def.key}
                className={`glass-inset rounded-2xl border transition-opacity ${
                  tpl.enabled
                    ? 'border-slate-200/70 dark:border-white/10'
                    : 'border-slate-200/40 opacity-65 dark:border-white/[0.05]'
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedKeys((prev) => ({ ...prev, [def.key]: !prev[def.key] }))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="text-slate-400">
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {def.title}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold capitalize ${KIND_BADGE[def.kind]}`}
                        >
                          {def.kind}
                        </span>
                        <code className="font-mono-tabular hidden text-[10px] text-slate-400 sm:inline">
                          {def.key}
                        </code>
                      </div>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {def.description}
                      </p>
                    </div>
                  </button>

                  {/* On/Off Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tpl.enabled}
                    aria-label={`Toggle ${def.title}`}
                    onClick={() => updateTemplate(def.key, { enabled: !tpl.enabled })}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      tpl.enabled
                        ? 'bg-emerald-500'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        tpl.enabled ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Expandable Editor & Live Preview */}
                {isExpanded && (
                  <div className="grid grid-cols-1 gap-4 border-t border-slate-200/70 p-4 lg:grid-cols-12 dark:border-white/10">
                    {/* Left: Editor + Clickable Placeholder Chips */}
                    <div className="space-y-2.5 lg:col-span-7">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          Message Template
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleResetSingle(def.key)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold text-slate-500 hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-200"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reset
                          </button>
                          <button
                            type="button"
                            disabled={isTestingThis || testingAlert}
                            onClick={() => void handleTestAlert(def.key)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-sky-700 hover:bg-sky-500/15 disabled:opacity-60 dark:text-sky-300"
                          >
                            <Send className="h-3 w-3" />
                            {isTestingThis ? 'Sending...' : 'Send Test'}
                          </button>
                        </div>
                      </div>

                      <textarea
                        ref={(el) => {
                          textareaRefs.current[def.key] = el
                        }}
                        rows={3}
                        value={tpl.body}
                        onChange={(e) => updateTemplate(def.key, { body: e.target.value })}
                        className="font-mono-tabular w-full rounded-xl border border-slate-200 bg-white/85 px-3 py-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-950/50 dark:text-slate-100"
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
                          <Sparkles className="h-3 w-3" />
                          Insert:
                        </span>
                        {def.variables.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleInsertVariable(def.key, v)}
                            className="font-mono-tabular rounded-lg border border-slate-200/80 bg-white/75 px-2 py-0.5 text-[10.5px] font-medium text-sky-700 transition-colors hover:border-sky-400 hover:bg-sky-500/10 dark:border-white/10 dark:bg-white/[0.06] dark:text-sky-300"
                          >
                            {`{{${v}}}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Right: Live Preview Bubble */}
                    <div className="lg:col-span-5">
                      <div className="mb-1.5 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                          <Eye className="h-3.5 w-3.5 text-sky-500" />
                          Live Preview
                        </span>
                        <span className="text-[10px] capitalize text-slate-400">
                          {alertCfg.provider} · {parseMode === 'html' ? 'Rich' : 'Plain'}
                        </span>
                      </div>
                      <div
                        className={`rounded-2xl border p-3 text-xs leading-relaxed shadow-xs ${
                          alertCfg.provider === 'discord'
                            ? 'border-l-4 border-slate-200 border-l-sky-500 bg-slate-100/80 text-slate-700 dark:border-white/10 dark:border-l-sky-400 dark:bg-slate-900/80 dark:text-slate-200'
                            : 'border-sky-200/70 bg-sky-50/70 text-slate-700 dark:border-sky-400/20 dark:bg-slate-900/75 dark:text-slate-200'
                        }`}
                      >
                        {previewLines.map((lineTokens, lineIdx) => (
                          <div key={lineIdx} className="min-h-[1.2em] break-words">
                            {renderTokens(lineTokens)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Sticky-like Footer Save Bar inside Template Manager */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Changes are persisted in <code className="font-mono-tabular">/etc/dashboard/alerts.json</code> and included in JSON Backup &amp; Restore.
          </span>
          <button
            type="button"
            disabled={savingAlerts}
            onClick={() => void handleSaveAlerts()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-500"
          >
            <Save className="h-3.5 w-3.5" />
            {savingAlerts ? 'Saving...' : 'Save Templates'}
          </button>
        </div>
      </section>
    </div>
  )
}
