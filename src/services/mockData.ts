import type {
  ArmMiniServer,
  DashboardSettings,
  DashboardSnapshot,
  IpCamera,
  QuickAppLink,
  WifiOverviewResponse,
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
  demo_wifi_24g: 'DemoPass-24G-Example!',
  demo_wifi_5g: 'DemoPass-5G-Example!',
  demo_wifi_guest: 'Guest-Demo-2026',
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
        supportedModes: ['b/g/n', 'b/g/n/ax', 'g', 'n', 'ax'],
        pureOnlySupported: false,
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
        ssidIds: ['demo_wifi_24g', 'demo_wifi_guest'],
      },
      {
        id: 'wifi1',
        band: '5G',
        status: 'up',
        mode: 'ac/ax',
        supportedModes: ['ac/ax', 'n', 'ac', 'ax'],
        pureOnlySupported: false,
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
        ssidIds: ['demo_wifi_5g'],
      },
    ],
    ssids: [
      {
        sectionId: 'demo_wifi_24g',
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
        sectionId: 'demo_wifi_5g',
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
        sectionId: 'demo_wifi_guest',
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
    ],
    guest: {
      enabled: false,
      band: '2.4G',
      sectionId: 'demo_wifi_guest',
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
