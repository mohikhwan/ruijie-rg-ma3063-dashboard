import type {
  ArmMiniServer,
  ClientDirectoryEntry,
  ClientTrafficEntry,
  DashboardSettings,
  DashboardSnapshot,
  DeviceIconKind,
  IpCamera,
  ParentalCategoryId,
  ParentalClientRuntimeState,
  ParentalConfig,
  ParentalResponse,
  QuickAppLink,
  WifiOverviewResponse,
  TrafficHistoryResponse,
  TrafficQuotaConfig,
  WanDailyPoint,
  WanHourlyPoint,
  WanMonthlyPoint,
} from '../types/dashboard'

export const DEFAULT_QUICK_APPS: QuickAppLink[] = [
  {
    id: 'ruijie',
    name: 'Ruijie eWeb',
    subtitle: 'Vendor UI',
    url: 'http://192.168.1.1/',
    icon: 'modem',
    accent: 'from-sky-500 to-indigo-500',
    status: 'active',
  },
  {
    id: 'luci',
    name: 'Classic LuCI',
    subtitle: 'Full Admin',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/status/overview',
    icon: 'luci',
    accent: 'from-rose-500 to-pink-500',
    status: 'active',
  },
  {
    id: 'network',
    name: 'Interfaces',
    subtitle: 'WAN / LAN',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/network/network',
    icon: 'yacd',
    accent: 'from-violet-500 to-purple-500',
    status: 'active',
  },
  {
    id: 'firewall',
    name: 'Firewall',
    subtitle: 'Traffic Rules',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/network/firewall',
    icon: 'adguard',
    accent: 'from-emerald-500 to-teal-500',
    status: 'active',
  },
  {
    id: 'dhcp',
    name: 'DHCP & DNS',
    subtitle: 'Leases',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/network/dhcp',
    icon: 'clash',
    accent: 'from-amber-500 to-orange-500',
    status: 'active',
  },
  {
    id: 'syslog',
    name: 'System Logs',
    subtitle: 'Logread',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/status/syslog',
    icon: 'terminal',
    accent: 'from-slate-700 to-slate-900',
    status: 'active',
  },
  {
    id: 'system',
    name: 'System Config',
    subtitle: 'Startup / Admin',
    url: 'http://192.168.1.1:8088/cgi-bin/luci/admin/system/system',
    icon: 'files',
    accent: 'from-blue-500 to-cyan-500',
    status: 'active',
  },
]

export const DEFAULT_SETTINGS: DashboardSettings = {
  routerUrl: 'http://192.168.1.1:8088',
  pollIntervalMs: 3000,
  hidePublicIp: false,
  quickApps: DEFAULT_QUICK_APPS,
}

export const INITIAL_SERVERS: ArmMiniServer[] = []
export const INITIAL_CAMERAS: IpCamera[] = []

export function triggerFallbackRamRelease(): number {
  return 0
}

export function generateFallbackSnapshot(
  savedServers: ArmMiniServer[],
  savedCameras: IpCamera[] = []
): DashboardSnapshot {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`

  return {
    source: 'fallback',
    fetchedAt: now.toISOString(),
    isp: {
      publicIp: 'Loading...',
      provider: 'Connecting to Ruijie RG-MA3063...',
      region: '-',
      country: '-',
      asn: '',
      latencyMs: 0,
    },
    system: {
      hostname: 'OpenWrt',
      model: 'Ruijie RG-MA3063 (IPQ5018)',
      targetPlatform: 'ipq/ipq50xx',
      firmwareVersion: 'OpenWrt Chaos Calmer 15.05.1',
      kernelVersion: '4.4.60',
      localTime,
      uptimeSeconds: 0,
      temperatureC: 0,
      cpuUsagePercent: 0,
      cpuCores: 2,
      loadAverage: [0, 0, 0],
      routerIp: '192.168.1.1',
    },
    memory: {
      totalMb: 185,
      usedMb: 0,
      freeMb: 0,
      bufferedMb: 0,
      cachedMb: 0,
      availableMb: 0,
    },
    storage: [],
    interfaces: [],
    switchPorts: [],
    clients: [],
    staticLeases: [],
    dhcpAccessControl: {
      mode: 'disabled',
      dynamicDhcp: true,
      lanDhcpSection: 'lan',
      whitelistCount: 0,
      blacklistCount: 0,
      blacklist: [],
      adminIp: null,
      adminMac: null,
    },
    processes: [],
    logs: [],
    conntrack: {
      active: 0,
      max: 16384,
    },
    servers: savedServers,
    cameras: savedCameras,
  }
}

export const MOCK_WIFI_KEYS: Record<string, string> = {
  wifi0_1: 'DemoPass-24G-Example!',
  wifi1_1: 'DemoPass-5G-Example!',
  wifi0_2: 'Guest-Demo-2026',
}

export function createMockWifiOverview(): WifiOverviewResponse {
  return {
    supported: true,
    radios: [
      {
        id: 'wifi0',
        band: '2.4G',
        status: 'up',
        mode: 'b/g/n/ax',
        supportedModes: ['b/g/n/ax', 'b/g/n', 'b/g', 'n/ax', 'n', 'g', 'b'],
        pureOnlySupported: true,
        modeOptions: [
          { name: 'b/g/n/ax', maxWidthMhz: 40, strict: false },
          { name: 'b/g/n', maxWidthMhz: 40, strict: false },
          { name: 'b/g', maxWidthMhz: 20, strict: false },
          { name: 'n/ax', maxWidthMhz: 40, strict: true },
          { name: 'n', maxWidthMhz: 40, strict: true },
          { name: 'g', maxWidthMhz: 20, strict: true },
          { name: 'b', maxWidthMhz: 20, strict: true },
        ],
        channel: 6,
        activeChannel: 6,
        allowedChannels: [
          { channel: 1, freqMhz: 2412, maxWidthMhz: 40 },
          { channel: 6, freqMhz: 2437, maxWidthMhz: 40 },
          { channel: 11, freqMhz: 2462, maxWidthMhz: 40 },
        ],
        bandwidth: '20',
        activeBandwidthMhz: 20,
        supportedBandwidths: ['auto', '20', '40'],
        country: 'ID',
        txPowerPreset: 'medium',
        txPowerDbm: 17,
        bandSteeringEnabled: false,
        ssidIds: ['wifi0_1', 'wifi0_2', 'wifi0_3'],
      },
      {
        id: 'wifi1',
        band: '5G',
        status: 'up',
        mode: 'a/n/ac/ax',
        supportedModes: ['a/n/ac/ax', 'a/n/ac', 'a/n', 'ac/ax', 'ac', 'n'],
        pureOnlySupported: true,
        modeOptions: [
          { name: 'a/n/ac/ax', maxWidthMhz: 80, strict: false },
          { name: 'a/n/ac', maxWidthMhz: 80, strict: false },
          { name: 'a/n', maxWidthMhz: 40, strict: false },
          { name: 'ac/ax', maxWidthMhz: 80, strict: true },
          { name: 'ac', maxWidthMhz: 80, strict: true },
          { name: 'n', maxWidthMhz: 40, strict: true },
        ],
        channel: 149,
        activeChannel: 149,
        allowedChannels: [
          { channel: 36, freqMhz: 5180, maxWidthMhz: 80 },
          { channel: 44, freqMhz: 5220, maxWidthMhz: 80 },
          { channel: 52, freqMhz: 5260, dfs: true, cacSeconds: 60, maxWidthMhz: 80 },
          { channel: 149, freqMhz: 5745, maxWidthMhz: 80 },
          { channel: 165, freqMhz: 5825, maxWidthMhz: 20 },
        ],
        bandwidth: '80',
        activeBandwidthMhz: 80,
        supportedBandwidths: ['auto', '20', '40', '80'],
        country: 'ID',
        txPowerPreset: 'high',
        txPowerDbm: 20,
        bandSteeringEnabled: false,
        ssidIds: ['wifi1_1', 'wifi1_3'],
      },
    ],
    ssids: [
      {
        sectionId: 'wifi0_1',
        radioId: 'wifi0',
        band: '2.4G',
        role: 'primary',
        ifname: 'ath0',
        ssid: 'Demo-Lab-24G',
        enabled: true,
        hidden: false,
        encryption: 'psk2',
        hasPassword: true,
        passwordLength: 21,
        isolate: false,
        clientCount: 6,
      },
      {
        sectionId: 'wifi1_1',
        radioId: 'wifi1',
        band: '5G',
        role: 'primary',
        ifname: 'ath1',
        ssid: 'Demo-Lab-5G',
        enabled: true,
        hidden: false,
        encryption: 'sae-mixed',
        hasPassword: true,
        passwordLength: 20,
        isolate: false,
        clientCount: 9,
      },
      {
        sectionId: 'wifi0_2',
        radioId: 'wifi0',
        band: '2.4G',
        role: 'guest',
        ifname: 'ath01',
        ssid: 'Demo-Lab-Guest',
        enabled: false,
        hidden: false,
        encryption: 'psk2',
        hasPassword: true,
        passwordLength: 15,
        isolate: true,
        clientCount: 0,
      },
      {
        sectionId: 'wifi0_3',
        radioId: 'wifi0',
        band: '2.4G',
        role: 'extra',
        slot: 3,
        vlanId: 20,
        vlanActive: true,
        subnet: '192.168.77.1',
        ifname: 'ath02',
        ssid: 'Demo-IoT',
        enabled: true,
        hidden: false,
        encryption: 'psk2',
        hasPassword: true,
        isolate: true,
        clientCount: 4,
      },
      {
        sectionId: 'wifi1_3',
        radioId: 'wifi1',
        band: '5G',
        role: 'extra',
        slot: 3,
        vlanId: 20,
        vlanActive: true,
        subnet: '192.168.77.1',
        ifname: 'ath12',
        ssid: 'Demo-IoT',
        enabled: true,
        hidden: false,
        encryption: 'psk2',
        hasPassword: true,
        isolate: true,
        clientCount: 1,
      },
    ],
    extraNetworks: { max: 3, free: 2, vlan: { min: 5, max: 4094 } },
    guest: {
      enabled: false,
      band: '2.4G',
      sectionId: 'wifi0_2',
      ssid: 'Demo-Lab-Guest',
      encryption: 'psk2',
      hasPassword: true,
      isolate: true,
      durationHours: 4,
      expiresAt: null,
    },
    adminConnection: {
      type: 'lan',
    },
    pendingConfirm: null,
    warnings: [],
  }
}

const GB = 1024 ** 3

function formatIsoDateLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatMonthLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

function computeMockCycle(today: Date, resetDay: number) {
  const clamped = Math.max(1, Math.min(28, Math.floor(resetDay || 1)))
  const y = today.getFullYear()
  const m = today.getMonth()
  const day = today.getDate()
  let start: Date
  let nextStart: Date
  if (day >= clamped) {
    start = new Date(y, m, clamped, 12, 0, 0)
    nextStart = new Date(y, m + 1, clamped, 12, 0, 0)
  } else {
    start = new Date(y, m - 1, clamped, 12, 0, 0)
    nextStart = new Date(y, m, clamped, 12, 0, 0)
  }
  const end = new Date(nextStart.getTime() - 86400_000)
  const todayNoon = new Date(y, m, day, 12, 0, 0)
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400_000) + 1)
  const daysElapsed = Math.max(
    1,
    Math.min(totalDays, Math.round((todayNoon.getTime() - start.getTime()) / 86400_000) + 1)
  )
  return {
    cycleStart: formatIsoDateLocal(start),
    cycleEnd: formatIsoDateLocal(end),
    totalDays,
    daysElapsed,
  }
}

interface MockClientSeed {
  mac: string
  hostname: string
  alias?: string
  icon?: DeviceIconKind
  ip: string
  active: boolean
  trusted: boolean
  connectionType: 'wifi' | 'lan'
  band?: string
  port?: number
  dailyRxGb: number
  dailyTxGb: number
  weeklyMult: number
  monthlyMult: number
}

const MOCK_CLIENT_SEEDS: MockClientSeed[] = [
  {
    mac: 'D8:3A:DD:41:90:11',
    hostname: 'armbian-stb-111',
    alias: 'Homelab Proxmox / STB',
    icon: 'server',
    ip: '192.168.1.111',
    active: true,
    trusted: true,
    connectionType: 'lan',
    port: 2,
    dailyRxGb: 9.8,
    dailyTxGb: 4.1,
    weeklyMult: 6.8,
    monthlyMult: 27.4,
  },
  {
    mac: 'A4:83:E7:2C:19:4F',
    hostname: 'MacBook-Pro-M3',
    alias: 'Workstation MacBook',
    icon: 'laptop',
    ip: '192.168.1.42',
    active: true,
    trusted: true,
    connectionType: 'wifi',
    band: '5G',
    dailyRxGb: 6.4,
    dailyTxGb: 1.5,
    weeklyMult: 6.3,
    monthlyMult: 24.8,
  },
  {
    mac: '74:C6:3B:88:12:A0',
    hostname: 'LG-OLED-LivingRoom',
    alias: 'Living Room OLED TV',
    icon: 'tv',
    ip: '192.168.1.55',
    active: true,
    trusted: true,
    connectionType: 'lan',
    port: 3,
    dailyRxGb: 8.2,
    dailyTxGb: 0.35,
    weeklyMult: 7.4,
    monthlyMult: 29.1,
  },
  {
    mac: '96:48:62:21:7D:EB',
    hostname: 'iPhone-16-Pro',
    alias: 'Ikhwan Phone',
    icon: 'smartphone',
    ip: '192.168.1.68',
    active: true,
    trusted: true,
    connectionType: 'wifi',
    band: '5G',
    dailyRxGb: 3.1,
    dailyTxGb: 0.65,
    weeklyMult: 6.9,
    monthlyMult: 26.2,
  },
  {
    mac: 'BC:24:11:7A:09:33',
    hostname: 'synology-ds220',
    alias: 'Home NAS & NVR',
    icon: 'nas',
    ip: '192.168.1.120',
    active: true,
    trusted: true,
    connectionType: 'lan',
    port: 4,
    dailyRxGb: 2.8,
    dailyTxGb: 3.4,
    weeklyMult: 7.1,
    monthlyMult: 30.5,
  },
  {
    mac: '48:E7:DA:55:02:19',
    hostname: 'PS5-Console',
    alias: 'PlayStation 5',
    icon: 'gaming',
    ip: '192.168.1.73',
    active: false,
    trusted: true,
    connectionType: 'wifi',
    band: '5G',
    dailyRxGb: 1.9,
    dailyTxGb: 0.22,
    weeklyMult: 14.5,
    monthlyMult: 48.0,
  },
  {
    mac: '3C:A6:F6:10:8B:44',
    hostname: 'iPad-Air',
    alias: 'Family iPad',
    icon: 'tablet',
    ip: '192.168.1.81',
    active: true,
    trusted: true,
    connectionType: 'wifi',
    band: '5G',
    dailyRxGb: 1.65,
    dailyTxGb: 0.18,
    weeklyMult: 6.4,
    monthlyMult: 22.9,
  },
  {
    mac: 'E4:FA:C4:90:31:02',
    hostname: 'tapo-c320ws-gate',
    alias: 'Front Gate Camera',
    icon: 'camera',
    ip: '192.168.1.201',
    active: true,
    trusted: true,
    connectionType: 'wifi',
    band: '2.4G',
    dailyRxGb: 0.14,
    dailyTxGb: 1.85,
    weeklyMult: 7.0,
    monthlyMult: 29.8,
  },
  {
    mac: 'AC:67:B2:44:71:C8',
    hostname: 'esp32-home-hub',
    alias: 'Smart Home Hub',
    icon: 'iot',
    ip: '192.168.1.150',
    active: true,
    trusted: true,
    connectionType: 'wifi',
    band: '2.4G',
    dailyRxGb: 0.12,
    dailyTxGb: 0.08,
    weeklyMult: 7.0,
    monthlyMult: 30.0,
  },
  {
    mac: '7E:91:3A:0F:62:D5',
    hostname: 'android-guest-9f2a',
    ip: '192.168.1.188',
    active: false,
    trusted: false,
    connectionType: 'wifi',
    band: '2.4G',
    dailyRxGb: 0.48,
    dailyTxGb: 0.07,
    weeklyMult: 3.1,
    monthlyMult: 5.2,
  },
]

function buildMockClientList(
  mode: 'daily' | 'weekly' | 'monthly',
  cleared = false
): ClientTrafficEntry[] {
  if (cleared) return []
  const raw = MOCK_CLIENT_SEEDS.map((c) => {
    const mult = mode === 'daily' ? 1 : mode === 'weekly' ? c.weeklyMult : c.monthlyMult
    const rxBytes = Math.round(c.dailyRxGb * mult * GB)
    const txBytes = Math.round(c.dailyTxGb * mult * GB)
    return {
      mac: c.mac,
      hostname: c.hostname,
      alias: c.alias,
      icon: c.icon,
      ip: c.ip,
      active: c.active,
      trusted: c.trusted,
      connectionType: c.connectionType,
      band: c.band,
      port: c.port,
      rxBytes,
      txBytes,
      totalBytes: rxBytes + txBytes,
      sharePercent: 0,
    }
  })
  const grandTotal = raw.reduce((acc, item) => acc + item.totalBytes, 0)
  return raw
    .map((item) => ({
      ...item,
      sharePercent: grandTotal > 0 ? Math.round((item.totalBytes / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
}

export function generateFallbackTrafficHistory(
  quotaOverride?: Partial<TrafficQuotaConfig>,
  clearedScope?: 'all' | 'wan' | 'clients' | null
): TrafficHistoryResponse {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const todayStr = formatIsoDateLocal(now)
  const weeklyStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 12, 0, 0)
  const weeklyStartStr = formatIsoDateLocal(weeklyStartDate)
  const curMonthStr = formatMonthLocal(now)
  const updatedAt = `${todayStr} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`

  const quota: TrafficQuotaConfig = {
    enabled: true,
    monthlyLimitGb: 1000,
    resetDay: 1,
    warnPercent: 80,
    alertEnabled: true,
    lastAlertCycle: '',
    ...quotaOverride,
  }

  const wanCleared = clearedScope === 'all' || clearedScope === 'wan'
  const clientsCleared = clearedScope === 'all' || clearedScope === 'clients'

  // 60-day deterministic WAN daily series (supports custom date range filters)
  const daily: WanDailyPoint[] = []
  for (let i = 59; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0)
    const ds = formatIsoDateLocal(d)
    if (wanCleared) {
      daily.push({ date: ds, rxBytes: 0, txBytes: 0 })
      continue
    }
    const dow = d.getDay()
    const isWeekend = dow === 0 || dow === 6
    const wave = Math.sin((60 - i) * 0.72) * 5.2 + Math.cos((60 - i) * 0.35) * 3.1
    const baseRxGb = (isWeekend ? 31.5 : 21.8) + wave + (i === 0 ? 4.2 : 0)
    const baseTxGb = baseRxGb * (0.16 + ((60 - i) % 4) * 0.025)
    daily.push({
      date: ds,
      rxBytes: Math.round(Math.max(8.5, baseRxGb) * GB),
      txBytes: Math.round(Math.max(1.8, baseTxGb) * GB),
    })
  }

  // 7-day deterministic WAN hourly series (24h diurnal profile peaking in evening)
  const hourlyWeights = [
    0.018, 0.012, 0.009, 0.008, 0.008, 0.012,
    0.024, 0.036, 0.042, 0.046, 0.048, 0.052,
    0.054, 0.050, 0.046, 0.048, 0.055, 0.062,
    0.072, 0.084, 0.088, 0.068, 0.038, 0.020,
  ]
  const hourlyByDate: Record<string, WanHourlyPoint[]> = {}
  const curHour = now.getHours()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0)
    const ds = formatIsoDateLocal(d)
    const dayEntry = daily.find((pt) => pt.date === ds)
    const pts: WanHourlyPoint[] = []
    for (let h = 0; h < 24; h++) {
      const hk = pad(h)
      if (wanCleared || !dayEntry || (i === 0 && h > curHour)) {
        pts.push({ hour: hk, rxBytes: 0, txBytes: 0 })
      } else {
        const jitter = 0.85 + (((i * 7 + h * 13) % 10) / 30)
        const w = hourlyWeights[h] * jitter
        pts.push({
          hour: hk,
          rxBytes: Math.round(dayEntry.rxBytes * w),
          txBytes: Math.round(dayEntry.txBytes * w),
        })
      }
    }
    hourlyByDate[ds] = pts
  }

  // 24-month deterministic WAN monthly series (supports Year selector)
  const monthly: WanMonthlyPoint[] = []
  const cycle = computeMockCycle(now, quota.resetDay)
  let todayRxBytes = 0
  let todayTxBytes = 0
  let cycleRxBytes = 0
  let cycleTxBytes = 0
  for (const pt of daily) {
    if (pt.date === todayStr) {
      todayRxBytes = pt.rxBytes
      todayTxBytes = pt.txBytes
    }
    if (pt.date >= cycle.cycleStart && pt.date <= cycle.cycleEnd) {
      cycleRxBytes += pt.rxBytes
      cycleTxBytes += pt.txBytes
    }
  }

  for (let i = 23; i >= 0; i--) {
    const md = new Date(now.getFullYear(), now.getMonth() - i, 1, 12, 0, 0)
    const ms = formatMonthLocal(md)
    if (wanCleared) {
      monthly.push({ month: ms, rxBytes: 0, txBytes: 0 })
    } else if (i === 0) {
      monthly.push({ month: ms, rxBytes: cycleRxBytes, txBytes: cycleTxBytes })
    } else {
      const rxGb = 640 + Math.sin(i * 1.1) * 145 + (i % 3) * 38
      const txGb = rxGb * 0.19
      monthly.push({
        month: ms,
        rxBytes: Math.round(rxGb * GB),
        txBytes: Math.round(txGb * GB),
      })
    }
  }

  // Per-client directory + granular hourly (3d), daily (31d), monthly (24m) maps
  const clientDirectory: Record<string, ClientDirectoryEntry> = {}
  for (const seed of MOCK_CLIENT_SEEDS) {
    clientDirectory[seed.mac] = {
      mac: seed.mac,
      hostname: seed.hostname,
      alias: seed.alias,
      icon: seed.icon,
      ip: seed.ip,
      active: seed.active,
      trusted: seed.trusted,
      connectionType: seed.connectionType,
      band: seed.band,
      port: seed.port,
    }
  }

  const clientsByDate: Record<string, Record<string, [number, number]>> = {}
  const clientsHourly: Record<string, Record<string, Record<string, [number, number]>>> = {}
  const clientsByMonth: Record<string, Record<string, [number, number]>> = {}

  if (!clientsCleared) {
    for (let i = 30; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0)
      const ds = formatIsoDateLocal(d)
      const isWeekend = d.getDay() === 0 || d.getDay() === 6
      const dayBucket: Record<string, [number, number]> = {}
      MOCK_CLIENT_SEEDS.forEach((c, cIdx) => {
        const factor = (isWeekend ? 1.2 : 0.92) * (0.75 + (((i * 5 + cIdx * 3) % 7) * 0.08))
        dayBucket[c.mac] = [
          Math.round(c.dailyRxGb * factor * GB),
          Math.round(c.dailyTxGb * factor * GB),
        ]
      })
      clientsByDate[ds] = dayBucket

      // Populate last 3 days of hourly per-client buckets
      if (i <= 2) {
        const hrBuckets: Record<string, Record<string, [number, number]>> = {}
        for (let h = 0; h < 24; h++) {
          if (i === 0 && h > curHour) continue
          const hk = pad(h)
          const hMap: Record<string, [number, number]> = {}
          MOCK_CLIENT_SEEDS.forEach((c, cIdx) => {
            const [drx, dtx] = dayBucket[c.mac]
            const cShift = hourlyWeights[(h + cIdx) % 24]
            const rxH = Math.round(drx * cShift)
            const txH = Math.round(dtx * cShift)
            if (rxH + txH > 0) hMap[c.mac] = [rxH, txH]
          })
          hrBuckets[hk] = hMap
        }
        clientsHourly[ds] = hrBuckets
      }
    }

    for (let i = 23; i >= 0; i--) {
      const md = new Date(now.getFullYear(), now.getMonth() - i, 1, 12, 0, 0)
      const ms = formatMonthLocal(md)
      const monBucket: Record<string, [number, number]> = {}
      MOCK_CLIENT_SEEDS.forEach((c, cIdx) => {
        const factor = 0.8 + (((i * 3 + cIdx * 5) % 8) * 0.06)
        monBucket[c.mac] = [
          Math.round(c.dailyRxGb * c.monthlyMult * factor * GB),
          Math.round(c.dailyTxGb * c.monthlyMult * factor * GB),
        ]
      })
      clientsByMonth[ms] = monBucket
    }
  }

  const cycleTotalBytes = cycleRxBytes + cycleTxBytes
  const dailyAvgBytes = Math.round(cycleTotalBytes / Math.max(1, cycle.daysElapsed))
  const projectedBytes = dailyAvgBytes * cycle.totalDays
  const limitBytes = quota.monthlyLimitGb * GB
  const quotaPercent =
    limitBytes > 0 ? Math.round((cycleTotalBytes / limitBytes) * 1000) / 10 : 0

  return {
    source: 'fallback',
    wanDevice: 'pppoe-wan',
    updatedAt,
    lastFlushedAt: `${todayStr} ${pad(Math.max(0, now.getHours() - 1))}:00:00`,
    quota,
    summary: {
      cycleStart: cycle.cycleStart,
      cycleEnd: cycle.cycleEnd,
      daysElapsed: cycle.daysElapsed,
      totalDays: cycle.totalDays,
      todayRxBytes,
      todayTxBytes,
      todayTotalBytes: todayRxBytes + todayTxBytes,
      cycleRxBytes,
      cycleTxBytes,
      cycleTotalBytes,
      dailyAvgBytes,
      projectedBytes,
      quotaPercent,
    },
    hourlyByDate,
    daily,
    monthly,
    clients: {
      daily: buildMockClientList('daily', clientsCleared),
      weekly: buildMockClientList('weekly', clientsCleared),
      monthly: buildMockClientList('monthly', clientsCleared),
    },
    clientDirectory,
    clientsHourly,
    clientsByDate,
    clientsByMonth,
    clientAccounting: {
      engine: 'iptables-mangle',
      offloadDetected: true,
      offloadType: 'qca-ecm',
      offloadNote:
        'Qualcomm ECM hardware offload is active on RG-MA3063 (Kernel 4.4.60); per-client iptables counters may under-count hardware-offloaded flows compared to WAN totals unless fast-path is paused or hardware-verified.',
      trackedClients: clientsCleared ? 0 : MOCK_CLIENT_SEEDS.length,
      dailyDate: todayStr,
      weeklyRange: { start: weeklyStartStr, end: todayStr },
      monthlyMonth: curMonthStr,
    },
  }
}

export interface ParentalCategoryPreset {
  id: ParentalCategoryId
  label: string
  description: string
  domains: string[]
}

export const PARENTAL_CATEGORY_PRESETS: ParentalCategoryPreset[] = [
  {
    id: 'social_video',
    label: 'Social Short Video',
    description: 'TikTok & short-form video feeds',
    domains: ['tiktok.com', 'tiktokv.com', 'tiktokcdn.com', 'musical.ly', 'douyin.com'],
  },
  {
    id: 'gaming_portals',
    label: 'Gaming Portals',
    description: 'Roblox, Epic Games & Steam portals',
    domains: ['roblox.com', 'rbxcdn.com', 'epicgames.com', 'steampowered.com', 'steamcommunity.com'],
  },
  {
    id: 'streaming',
    label: 'Video Streaming',
    description: 'Netflix, Twitch & Disney+',
    domains: ['netflix.com', 'twitch.tv', 'disneyplus.com'],
  },
  {
    id: 'adult_safe',
    label: 'Adult Content Filter',
    description: 'Common adult sites (DNS block)',
    domains: ['pornhub.com', 'xvideos.com', 'xnxx.com', 'redtube.com', 'xhamster.com', 'onlyfans.com'],
  },
]

function parseHhmmToMin(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s)
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

export function evaluateParentalRuntimeLocal(
  config: ParentalConfig,
  now = new Date()
): Omit<ParentalResponse, 'source'> {
  const pad = (n: number) => String(n).padStart(2, '0')
  const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const nowTs = Math.floor(now.getTime() / 1000)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const nowWday = now.getDay()

  const clientStates: Record<string, ParentalClientRuntimeState> = {}
  const activeSet = new Set<string>()

  for (const rule of config.clientSchedules) {
    const mac = rule.mac.toUpperCase()
    const st: ParentalClientRuntimeState = clientStates[mac] ?? {
      mac,
      currentlyBlocked: false,
      activeRuleIds: [],
      overrideActive: false,
      overrideUntil: 0,
    }
    if (rule.overrideUntil > nowTs) {
      st.overrideActive = true
      if (rule.overrideUntil > st.overrideUntil) st.overrideUntil = rule.overrideUntil
    }
    if (rule.enabled && rule.overrideUntil <= nowTs) {
      const sMin = parseHhmmToMin(rule.startTime)
      const eMin = parseHhmmToMin(rule.endTime)
      if (sMin !== null && eMin !== null && sMin !== eMin) {
        let inWindow = false
        if (sMin < eMin) {
          inWindow = nowMin >= sMin && nowMin < eMin && rule.days.includes(nowWday)
        } else {
          if (nowMin >= sMin) {
            inWindow = rule.days.includes(nowWday)
          } else if (nowMin < eMin) {
            const prevDay = (nowWday + 6) % 7
            inWindow = rule.days.includes(prevDay)
          }
        }
        if (inWindow) {
          st.currentlyBlocked = true
          st.activeRuleIds.push(rule.id)
          activeSet.add(mac)
        }
      }
    }
    clientStates[mac] = st
  }

  const hiddenSet = new Set<string>(config.hiddenCategories ?? [])
  const effDomains = new Set<string>()
  if (config.domainBlockingEnabled) {
    for (const catId of config.enabledCategories) {
      if (hiddenSet.has(catId)) continue
      const builtin = PARENTAL_CATEGORY_PRESETS.find((p) => p.id === catId)
      if (builtin) {
        const list = config.categoryOverrides?.[catId] ?? builtin.domains
        list.forEach((d) => effDomains.add(d))
      } else {
        const custom = config.customCategories?.find((c) => c.id === catId)
        custom?.domains.forEach((d) => effDomains.add(d))
      }
    }
    for (const d of config.blockedDomains) {
      effDomains.add(d)
    }
  }

  return {
    config,
    localTime,
    serverTimestamp: nowTs,
    activeBlockedMacs: Array.from(activeSet),
    clientStates,
    effectiveDomainCount: effDomains.size,
  }
}

export const DEFAULT_DEMO_PARENTAL_CONFIG: ParentalConfig = {
  clientSchedules: [
    {
      id: 'rule-kids-ipad-bedtime',
      mac: '3C:A6:F6:10:8B:44',
      label: 'Kids iPad Bedtime',
      enabled: true,
      days: [0, 1, 2, 3, 4],
      startTime: '21:30',
      endTime: '06:30',
      overrideUntil: 0,
    },
    {
      id: 'rule-ps5-study',
      mac: '48:E7:DA:55:02:19',
      label: 'PS5 Study Hours',
      enabled: true,
      days: [1, 2, 3, 4, 5],
      startTime: '16:00',
      endTime: '19:30',
      overrideUntil: 0,
    },
  ],
  blockedDomains: ['example-distraction.com', 'shorts-feed.example.net'],
  enabledCategories: ['adult_safe'],
  domainBlockingEnabled: true,
}

export function generateFallbackParentalResponse(
  configOverride?: ParentalConfig
): ParentalResponse {
  const cfg = configOverride ?? DEFAULT_DEMO_PARENTAL_CONFIG
  return {
    source: 'fallback',
    ...evaluateParentalRuntimeLocal(cfg),
  }
}
