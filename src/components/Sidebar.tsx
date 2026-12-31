import React from 'react'
import {
  Activity,
  Bell,
  CalendarClock,
  Camera,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Router,
  Server,
  Settings,
  Terminal,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import type { DashboardUpdateInfo, NavSection } from '../types/dashboard'
import { CURRENT_APP_VERSION, CURRENT_GIT_SHA } from '../services/api'

const GITHUB_REPO_URL = 'https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard'
const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`
const APP_VERSION = CURRENT_APP_VERSION
const GIT_SHA = CURRENT_GIT_SHA

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
)

const RuijieMark: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7.1 8.4H11.1L7.9 19.5H3.9L7.1 8.4Z" />
    <path d="M5.7 4.5H16.5C19.8 4.5 21.4 6.2 21.2 8.9C21 11.7 18.8 13.4 15.1 14L19.8 19.5H15.1L10.6 13.6C14.7 12.1 17.2 10.6 17.3 8.8C17.4 7.5 16.5 7 14.8 7H4.8L5.7 4.5Z" />
  </svg>
)

const OpenWrtMark: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="13.8" r="1.85" fill="currentColor" />
    <path
      d="M8.89 10.69A4.4 4.4 0 0 1 15.11 10.69"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="butt"
    />
    <path
      d="M6.82 7.84A7.9 7.9 0 0 1 17.18 7.84"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="butt"
    />
    <path
      d="M17.96 8.62A7.9 7.9 0 1 1 6.04 8.62"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="butt"
    />
    <path
      d="M4.16 5.39A11.5 11.5 0 0 1 19.84 5.39"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="butt"
    />
  </svg>
)

interface SidebarProps {
  active: NavSection
  onSelect: (section: NavSection) => void
  routerIp: string
  hostname: string
  firmwareVersion?: string
  onlineServers: number
  totalServers: number
  onlineCameras: number
  totalCameras: number
  activeClients?: number
  totalClients?: number
  source: 'live' | 'fallback'
  mobileOpen: boolean
  onCloseMobile: () => void
  collapsed: boolean
  onToggleCollapse: () => void
  routerUrl: string
  username?: string
  onLogout: () => void
  updateInfo?: DashboardUpdateInfo | null
  onOpenSystemUpdate?: () => void
  unreadAlertsCount?: number
  activeParentalBlockedCount?: number
}

const NAV_ITEMS: {
  id: NavSection
  label: string
  icon: React.FC<{ className?: string }>
  badgeKey?: 'servers' | 'cameras' | 'clients' | 'parental' | 'notifications'
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'network', label: 'Network', icon: Network },
  { id: 'wifi', label: 'Wi-Fi & Guest', icon: Wifi },
  { id: 'clients', label: 'Clients', icon: Users, badgeKey: 'clients' },
  { id: 'servers', label: 'Mini Servers', icon: Server, badgeKey: 'servers' },
  { id: 'cameras', label: 'IP Cameras', icon: Camera, badgeKey: 'cameras' },
  { id: 'parental', label: 'Parental Controls', icon: CalendarClock, badgeKey: 'parental' },
  { id: 'system', label: 'System & Logs', icon: Activity },
  { id: 'notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' },
  { id: 'settings', label: 'Connection', icon: Settings },
]

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  routerIp,
  hostname,
  firmwareVersion,
  onlineServers,
  totalServers,
  onlineCameras,
  totalCameras,
  activeClients = 0,
  totalClients = 0,
  source,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  routerUrl,
  username,
  onLogout,
  updateInfo,
  onOpenSystemUpdate,
  unreadAlertsCount = 0,
  activeParentalBlockedCount = 0,
}) => {
  const hasUpdate = Boolean(updateInfo?.updateAvailable && updateInfo?.latestVersion)
  const baseRouter = routerUrl.replace(/\/+$/, '')
  const routerHostOnly = baseRouter.replace(/:\d+$/, '')
  const fwTag = firmwareVersion?.match(/\d+\.\d+(?:\.\d+)?/)?.[0] || 'OpenWrt'

  const luciLinks = [
    ...(baseRouter.includes(':8088')
      ? [{ label: 'Ruijie Web', href: `${routerHostOnly}/`, icon: RuijieMark }]
      : [{ label: 'Terminal', href: `${routerHostOnly}:7681`, icon: Terminal }]),
    { label: 'LuCI Admin', href: `${baseRouter}/cgi-bin/luci/admin/status/overview`, icon: OpenWrtMark },
  ]

  const renderContent = (isCollapsed: boolean) => (
    <aside
      className={`flex h-full w-full flex-col overflow-x-hidden ${
        isCollapsed ? 'px-2 py-3' : 'p-4'
      }`}
    >
      {/* Brand Identity */}
      <div
        className={`flex shrink-0 items-center pt-0.5 ${
          isCollapsed ? 'mb-3 flex-col gap-2' : 'mb-4 justify-between px-2'
        }`}
      >
        <div
          className={`flex min-w-0 items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}
          title={isCollapsed ? `${hostname} (${routerIp})` : undefined}
        >
          <div
            className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-600 text-white shadow-md shadow-sky-500/25 ${
              isCollapsed ? 'h-9 w-9' : 'h-10 w-10'
            }`}
          >
            <Router className={isCollapsed ? 'h-4.5 w-4.5' : 'h-5 w-5'} />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                  {hostname}
                </h1>
              </div>
              <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {routerIp}
              </p>
            </div>
          )}
        </div>

        {/* Desktop Collapse / Expand Button */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white lg:flex"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {/* Mobile Close Button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Navigation Region */}
      <div
        className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden ${
          isCollapsed ? 'no-scrollbar' : 'pr-0.5'
        }`}
      >
        {/* Navigation Section */}
        {isCollapsed ? (
          <div className="mx-2 mb-2 border-t border-slate-200/70 dark:border-white/10" />
        ) : (
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            Dashboard
          </div>
        )}
        <nav className={isCollapsed ? 'space-y-1' : 'space-y-0.5'}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = active === item.id
            const badgeText =
              item.badgeKey === 'servers'
                ? `${onlineServers}/${totalServers}`
                : item.badgeKey === 'cameras'
                  ? `${onlineCameras}/${totalCameras}`
                  : item.badgeKey === 'clients' && totalClients > 0
                    ? `${activeClients}/${totalClients}`
                    : item.badgeKey === 'parental' && activeParentalBlockedCount > 0
                      ? `${activeParentalBlockedCount}`
                      : item.badgeKey === 'notifications' && unreadAlertsCount > 0
                        ? `${unreadAlertsCount}`
                        : null
            const compactCount =
              item.badgeKey === 'servers'
                ? totalServers
                : item.badgeKey === 'cameras'
                  ? totalCameras
                  : item.badgeKey === 'clients'
                    ? activeClients
                    : item.badgeKey === 'parental'
                      ? activeParentalBlockedCount
                      : item.badgeKey === 'notifications'
                        ? unreadAlertsCount
                        : null
            const isAlertBadge = item.badgeKey === 'notifications' && unreadAlertsCount > 0
            const isParentalBadge = item.badgeKey === 'parental' && activeParentalBlockedCount > 0

            return (
              <button
                key={item.id}
                type="button"
                title={
                  isCollapsed
                    ? badgeText
                      ? `${item.label} (${badgeText})`
                      : item.label
                    : undefined
                }
                aria-label={item.label}
                onClick={() => {
                  onSelect(item.id)
                  onCloseMobile()
                }}
                className={`group relative flex items-center rounded-xl text-[13px] font-medium transition-all ${
                  isCollapsed
                    ? 'mx-auto h-9 w-9 justify-center p-0'
                    : 'w-full justify-between px-3 py-2'
                } ${
                  isActive
                    ? 'bg-sky-500/12 text-sky-700 shadow-[inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-sky-400/15 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <span className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>

                {isCollapsed && compactCount !== null && compactCount > 0 && (
                  <span
                    className={`font-mono-tabular pointer-events-none absolute top-0.5 right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 text-[8.5px] leading-none font-bold text-white shadow-xs ${
                      isAlertBadge
                        ? 'bg-rose-500'
                        : isParentalBadge
                          ? 'bg-violet-500'
                          : 'bg-sky-500'
                    }`}
                  >
                    {compactCount}
                  </span>
                )}

                {!isCollapsed && badgeText && (
                  <span
                    className={`font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isAlertBadge
                        ? 'bg-rose-500 text-white'
                        : isParentalBadge
                          ? 'bg-violet-500/15 text-violet-700 dark:bg-violet-400/20 dark:text-violet-300'
                          : isActive
                            ? 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* LuCI Direct Shortcuts */}
        {isCollapsed ? (
          <div className="mx-2 my-2 border-t border-slate-200/70 dark:border-white/10" />
        ) : (
          <div className="mt-5 mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            Ruijie LuCI
          </div>
        )}
        <div className={isCollapsed ? 'space-y-0.5 pb-1' : 'space-y-0.5 pb-1'}>
          {luciLinks.map((link) => {
            const Icon = link.icon
            return (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                title={isCollapsed ? `${link.label} (Ruijie LuCI)` : undefined}
                aria-label={link.label}
                className={`group flex items-center rounded-xl text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-200 ${
                  isCollapsed
                    ? 'mx-auto h-8 w-8 justify-center p-0'
                    : 'justify-between px-3 py-1.5'
                }`}
              >
                <span className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-sky-500" />
                  {!isCollapsed && <span className="truncate">{link.label}</span>}
                </span>
                {!isCollapsed && (
                  <ExternalLink className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
                )}
              </a>
            )
          })}
        </div>
      </div>

      {/* Footer Status, Account, Version & GitHub */}
      {isCollapsed ? (
        <div className="glass-inset mt-2 flex shrink-0 flex-col items-center gap-1.5 rounded-2xl py-2">
          <div
            title={
              source === 'live'
                ? `Live · ${routerIp} · OpenWrt ${fwTag}`
                : `Standby · ${routerIp} · OpenWrt ${fwTag}`
            }
            className="relative flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
          >
            <Router className="h-4 w-4" />
            <span className="absolute top-0.5 right-0.5 flex h-2.5 w-2.5">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  source === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                  source === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </span>
          </div>
          {hasUpdate ? (
            <button
              type="button"
              onClick={() => {
                onOpenSystemUpdate?.()
                onCloseMobile()
              }}
              title={`Update available: v${updateInfo?.latestVersion} (installed v${APP_VERSION})`}
              aria-label="Update available"
              className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 transition-colors hover:bg-amber-500/25 dark:text-amber-400"
            >
              <GitHubMark className="h-3.5 w-3.5" />
              <span className="absolute top-0.5 right-0.5 flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
              </span>
            </button>
          ) : (
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              title={`GitHub Repo · v${APP_VERSION}${GIT_SHA ? ` (${GIT_SHA})` : ''}`}
              aria-label="GitHub Repo"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <GitHubMark className="h-3.5 w-3.5" />
            </a>
          )}
          <div className="w-6 border-t border-slate-200/70 dark:border-white/10" />
          <button
            type="button"
            onClick={onLogout}
            title={`Logout (${username || 'admin'})`}
            aria-label="Logout"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="glass-inset mt-3 shrink-0 rounded-2xl p-3">
          {/* Authenticated User + Logout */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div
                title={
                  source === 'live'
                    ? `Live · ${routerIp} · OpenWrt ${fwTag}`
                    : `Standby · ${routerIp}`
                }
                className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400"
              >
                <User className="h-3.5 w-3.5" />
                <span
                  className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                    source === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </div>
              <span className="truncate font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200">
                {username || 'admin'}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
            >
              <LogOut className="h-3 w-3" />
              Logout
            </button>
          </div>

          {/* App Version + GitHub Repo Link */}
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[10.5px] dark:border-white/10">
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              title={`RG-MA3063 Dashboard v${APP_VERSION}${GIT_SHA ? ` (${GIT_SHA})` : ''} — View releases`}
              className="inline-flex items-center gap-1 font-mono-tabular text-slate-400 transition-colors hover:text-sky-600 dark:text-slate-500 dark:hover:text-sky-400"
            >
              <span className="rounded bg-slate-900/[0.05] px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                v{APP_VERSION}
              </span>
              {GIT_SHA && <span className="text-[9.5px] opacity-75">{GIT_SHA}</span>}
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-medium text-slate-500 transition-colors hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <GitHubMark className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-800 dark:group-hover:text-white" />
              <span>GitHub</span>
              <ExternalLink className="h-2.5 w-2.5 opacity-55 transition-opacity group-hover:opacity-100" />
            </a>
          </div>

          {hasUpdate && (
            <button
              type="button"
              onClick={() => {
                onOpenSystemUpdate?.()
                onCloseMobile()
              }}
              className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl bg-amber-500/12 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/25 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse-dot" />
                Update available
              </span>
              <span className="font-mono-tabular rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px]">
                v{updateInfo?.latestVersion}
              </span>
            </button>
          )}
        </div>
      )}
    </aside>
  )

  return (
    <>
      {/* Desktop Frosted Sidebar */}
      <div
        className={`glass-panel-strong hidden transition-[width] duration-200 ease-out lg:fixed lg:inset-y-4 lg:left-4 lg:z-30 lg:flex lg:flex-col lg:overflow-hidden lg:rounded-3xl ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-[256px]'
        }`}
      >
        {renderContent(collapsed)}
      </div>

      {/* Mobile Drawer (always expanded) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="glass-panel-strong relative z-10 flex h-full w-[264px] flex-col overflow-hidden shadow-2xl">
            {renderContent(false)}
          </div>
        </div>
      )}
    </>
  )
}
