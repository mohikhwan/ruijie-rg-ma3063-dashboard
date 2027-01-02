export type NavSection =
  | 'overview'
  | 'servers'
  | 'cameras'
  | 'network'
  | 'wifi'
  | 'clients'
  | 'parental'
  | 'system'
  | 'notifications'
  | 'settings'
export type ThemeMode = 'light' | 'dark' | 'auto'

export interface IspInfo {
  publicIp: string
  provider: string
  region: string
  country: string
  asn?: string
  latencyMs: number
}

export interface IspTargetProbe {
  id: string
  label: string
  host: string
  avgMs: number
  minMs: number
  maxMs: number
  jitterMs: number
  lossPercent: number
  status: 'healthy' | 'degraded' | 'down'
}

export interface IspHistoryPoint {
  time: string
  avgMs: number
  lossPercent: number
}

export interface WanEventEntry {
  time: string
  event: 'up' | 'down' | 'ip_changed'
  detail: string
}

export type SpeedtestPhase = 'idle' | 'ping' | 'download' | 'upload' | 'done' | 'cancelled' | 'error'

export interface SpeedtestHistoryItem {
  testedAt: string
  downloadMbps: number
  uploadMbps: number
  pingMs: number
  jitterMs: number
  server: string
  protocol?: 'https' | 'http'
  streams?: number
}

export interface SpeedtestStatus {
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'error'
  phase: SpeedtestPhase
  startedAt?: number
  elapsedSec: number
  downloadMbps: number
  uploadMbps: number
  pingMs: number
  jitterMs: number
  server: string
  protocol?: 'https' | 'http'
  streams?: number
  testedAt: string
  error?: string
  history: SpeedtestHistoryItem[]
}

export interface IspHealthInfo {
  overallStatus: 'healthy' | 'degraded' | 'down'
  avgLatencyMs: number
  avgJitterMs: number
  packetLossPercent: number
  checkedAt: string
  targets: IspTargetProbe[]
  history: IspHistoryPoint[]
  wanEvents: WanEventEntry[]
}

export interface ThermalZone {
  id: string
  label: string
  tempC: number
}

export interface RouterSystemInfo {
  hostname: string
  model: string
  targetPlatform: string
  firmwareVersion: string
  kernelVersion: string
  localTime: string
  uptimeSeconds: number
  temperatureC: number
  thermalZones?: ThermalZone[]
  cpuUsagePercent: number
  cpuCores: number
  loadAverage: [number, number, number]
  routerIp: string
}

export interface MemoryInfo {
  totalMb: number
  usedMb: number
  freeMb: number
  bufferedMb: number
  cachedMb: number
  availableMb: number
}

export interface StorageMount {
  mount: string
  device: string
  filesystem: string
  totalGb: number
  usedGb: number
  percent: number
}

export interface NetworkInterface {
  id: string
  name: string
  device: string
  protocol: string
  status: 'up' | 'down'
  ipv4: string
  gateway?: string
  rxMbps: number
  txMbps: number
  rxTotalGb: number
  txTotalGb: number
  rxPackets?: number
  txPackets?: number
  uptimeSeconds: number
  mac?: string
  bridgeMembers?: string[]
}

export interface SwitchPortInfo {
  id: number
  label: string
  role: 'WAN' | 'LAN' | string
  connected: boolean
  enabled?: boolean
  speedMbps: number
  duplex?: 'full' | 'half'
}

export interface StaticDhcpLease {
  sectionId: string
  mac: string
  ip: string
  name?: string
}

export type DhcpAclMode = 'disabled' | 'blacklist' | 'whitelist'

export interface DhcpBlacklistEntry {
  sectionId?: string
  mac: string
  name?: string
  note?: string
  addedAt?: string
  enforced?: boolean
}

export interface DhcpAccessControl {
  mode: DhcpAclMode
  dynamicDhcp: boolean
  lanDhcpSection: string
  whitelistCount: number
  blacklistCount: number
  blacklist: DhcpBlacklistEntry[]
  adminIp?: string | null
  adminMac?: string | null
}

export type DeviceIconKind =
  | 'laptop'
  | 'smartphone'
  | 'tablet'
  | 'server'
  | 'camera'
  | 'tv'
  | 'router'
  | 'ap'
  | 'switch'
  | 'nas'
  | 'printer'
  | 'gaming'
  | 'iot'

export type ClientBlockMode = 'wan' | 'full'

export interface ClientControlStatus {
  shaperEngine: 'tc-htb' | 'iptables-hashlimit' | 'none' | string
  wanDevice?: string
  fastPathMode?: string
  appliedRules?: number
  blockedCount: number
  scheduledBlockedCount?: number
  scheduledBlockedMacs?: string[]
  limitedCount: number
  appliedAt?: string
}

export interface DhcpClient {
  hostname: string
  alias?: string
  icon?: DeviceIconKind
  notes?: string
  ip: string
  mac: string
  interface: string
  leaseExpires: string
  active: boolean
  trusted?: boolean
  blocked?: boolean
  blockMode?: ClientBlockMode
  limitDownKbps?: number
  limitUpKbps?: number
  staticLease?: boolean
  staticLeaseIp?: string
  staticLeaseName?: string
  dhcpBlacklisted?: boolean
  isCurrentAdmin?: boolean
  connectionType?: 'wifi' | 'lan'
  band?: string
  ssid?: string
  rssi?: number
  port?: number
  linkSpeedMbps?: number
  uptimeSeconds?: number
  inactiveSeconds?: number
  rxKbps?: number
  txKbps?: number
}

export interface ProcessItem {
  pid: number
  user: string
  command: string
  cpuPercent: number
  memMb: number
  state: string
}

export interface SystemLogEntry {
  id: string
  timestamp: string
  level: 'info' | 'warn' | 'err'
  daemon: string
  message: string
}

export interface TelemetryPoint {
  time: string
  cpu: number
  temp: number
  rxMbps: number
  txMbps: number
  memPercent: number
}

export interface ServerServiceLink {
  name: string
  port: number
  protocol?: 'http' | 'https'
  path?: string
}

export type ServerProbeMode = 'agent' | 'ssh' | 'ping'

export interface ArmMiniServer {
  id: string
  name: string
  hostname: string
  ip: string
  model: string
  arch: string
  os: string
  kernel: string
  role: string
  status: 'online' | 'degraded' | 'offline'
  probeMode: ServerProbeMode
  agentPort: number
  sshUser: string
  sshPort: number
  latencyMs: number
  uptimeSeconds: number
  cpuPercent: number
  cpuCores: number
  memUsedMb: number
  memTotalMb: number
  diskUsedGb: number
  diskTotalGb: number
  tempC: number
  load1m: number
  containersRunning: number
  containersTotal: number
  services: ServerServiceLink[]
  tags: string[]
  lastSeen: string
  notes?: string
}

export type CameraProtocol = 'rtsp' | 'onvif' | 'http'
export type CameraStatus = 'online' | 'offline'

export interface IpCamera {
  id: string
  name: string
  location: string
  ip: string
  brand: string
  model: string
  rtspPort: number
  rtspPath: string
  httpPort: number
  snapshotUrl?: string
  webUrl?: string
  username?: string
  resolution?: string
  protocol: CameraProtocol
  status: CameraStatus
  rtspOpen?: boolean
  latencyMs: number
  lastSeen: string
  tags: string[]
  notes?: string
}

export interface QuickAppLink {
  id: string
  name: string
  subtitle: string
  url: string
  icon: 'clash' | 'adguard' | 'yacd' | 'modem' | 'terminal' | 'files' | 'luci'
  accent: string
  status?: 'active' | 'idle'
}

export interface DashboardSnapshot {
  source: 'live' | 'fallback'
  fetchedAt: string
  isp: IspInfo
  ispHealth?: IspHealthInfo
  telemetryHistory?: TelemetryPoint[]
  system: RouterSystemInfo
  memory: MemoryInfo
  storage: StorageMount[]
  interfaces: NetworkInterface[]
  switchPorts?: SwitchPortInfo[]
  clients: DhcpClient[]
  staticLeases?: StaticDhcpLease[]
  dhcpAccessControl?: DhcpAccessControl
  clientControlStatus?: ClientControlStatus | null
  processes: ProcessItem[]
  logs: SystemLogEntry[]
  conntrack: {
    active: number
    max: number
  }
  servers: ArmMiniServer[]
  cameras: IpCamera[]
}

export type AlertTemplateKey =
  | 'header'
  | 'footer'
  | 'router_temp_alert'
  | 'router_temp_recovery'
  | 'server_temp_alert'
  | 'server_temp_recovery'
  | 'server_offline'
  | 'server_online'
  | 'camera_offline'
  | 'camera_online'
  | 'wan_down'
  | 'wan_up'
  | 'wan_ip_changed'
  | 'isp_degraded'
  | 'isp_recovered'
  | 'wan_fup_warning'
  | 'unknown_device_joined'
  | 'unknown_device_left'

export interface AlertTemplateConfig {
  enabled: boolean
  body: string
}

export interface AlertConfig {
  enabled: boolean
  provider: 'telegram' | 'ntfy' | 'discord'
  parseMode?: 'html' | 'plain'
  checkIntervalMin?: number
  telegramBotToken: string
  telegramChatId: string
  telegramThreadId: string
  webhookUrl: string
  tempThresholdC: number
  routerTempThresholdC: number
  packetLossThreshold: number
  ispLatencyThresholdMs: number
  notifyOfflineServers: boolean
  notifyOfflineCameras: boolean
  notifyWanDown: boolean
  notifyNewDevice: boolean
  notifyIspDegraded: boolean
  templates?: Partial<Record<AlertTemplateKey, AlertTemplateConfig>>
}

export type WifiScheduleBand = '2.4G' | '5G' | 'guest'

export interface RouterSchedulesConfig {
  reboot: {
    enabled: boolean
    days: number[]
    time: string
  }
  led: {
    manualOff: boolean
    nightModeEnabled: boolean
    offTime: string
    onTime: string
  }
  wifi: {
    enabled: boolean
    bands: WifiScheduleBand[]
    days: number[]
    offTime: string
    onTime: string
  }
}

export interface RouterSchedulesResponse {
  schedules: RouterSchedulesConfig
  localTime: string
  ledOff: boolean
  ledCount: number
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'restarting'
  | 'done'
  | 'error'

export interface DashboardUpdateInfo {
  currentVersion: string
  latestVersion: string
  latestTag: string
  releaseName: string
  publishedAt: string
  releaseUrl: string
  releaseNotes?: string
  assetName?: string
  assetUrl?: string
  assetSize?: number
  updateAvailable: boolean
  checkedAt?: string
  source?: 'router' | 'github-direct'
  error?: string
}

export interface DashboardUpdateJobState {
  status: 'idle' | 'running' | 'done' | 'error'
  phase: UpdatePhase
  targetVersion?: string
  message?: string
  error?: string
  startedAt?: number
  elapsedSec?: number
  finishedAt?: string
}

export interface DashboardSettings {
  routerUrl: string
  pollIntervalMs: number
  hidePublicIp: boolean
  quickApps: QuickAppLink[]
}

export type WifiBand = '2.4G' | '5G'

export type WifiEncryption =
  | 'none'
  | 'psk2'
  | 'psk-mixed'
  | 'sae-mixed'
  | 'sae'
  | 'wep'
  | (string & {})

export type WifiTxPowerPreset = 'low' | 'medium' | 'high'

export type WifiMode =
  | 'b/g/n'
  | 'b/g/n/ax'
  | 'b/g'
  | 'n/ax'
  | 'n'
  | 'g'
  | 'b'
  | 'a/n/ac/ax'
  | 'a/n/ac'
  | 'a/n'
  | 'ac/ax'
  | 'ac'
  | (string & {})

export type WifiChannelWidth = 'auto' | '20' | '40' | '80' | '160'

export interface WifiChannelOption {
  channel: number
  freqMhz?: number
  dfs?: boolean
  cacSeconds?: number
  maxWidthMhz?: number
}

export interface WifiRadioInfo {
  id: string
  band: WifiBand
  status: 'up' | 'disabled'
  mode: WifiMode
  supportedModes: WifiMode[]
  pureOnlySupported?: boolean
  modeOptions?: { name: WifiMode; maxWidthMhz: number; strict: boolean }[]
  channel: number | 'auto'
  activeChannel?: number
  allowedChannels: WifiChannelOption[]
  bandwidth: WifiChannelWidth
  activeBandwidthMhz?: number
  supportedBandwidths?: WifiChannelWidth[]
  country?: string
  txPowerPreset: WifiTxPowerPreset
  txPowerDbm?: number
  bandSteeringEnabled?: boolean
  ssidIds: string[]
}

export type WifiVlanMode = 'lan_routed' | 'wan_bridge'

export interface WifiSsidInfo {
  sectionId: string
  radioId: string
  band: WifiBand
  role: 'primary' | 'extra' | 'guest'
  /** Extra networks only: entries that share a slot are one network on two bands */
  slot?: number
  vlanId?: number
  /** Local routed VLAN on LAN ports (switch1 / eth1.<vid>) vs pure L2 WAN bridge (eth0.<vid>) */
  vlanMode?: WifiVlanMode
  /** Underlying tagged interface (e.g. eth1.10 or eth0.100) */
  vlanInterface?: string
  /** True only while the VLAN bridge and its firewall rules are verified on the router */
  vlanActive?: boolean
  subnet?: string
  ifname?: string
  ssid: string
  enabled: boolean
  hidden: boolean
  encryption: WifiEncryption
  hasPassword: boolean
  passwordLength?: number
  isolate?: boolean
  clientCount: number
}

export interface WifiGuestConfig {
  supported?: boolean
  /** True only while the guest bridge and its firewall chains are verified on the router */
  isolationActive?: boolean
  enabled: boolean
  band: '2.4G'
  sectionId?: string
  ssid: string
  encryption: WifiEncryption
  hasPassword: boolean
  isolate: boolean
  durationHours: number
  expiresAt?: number | null
  bandwidthCapKbps?: number
}

export interface WifiAdminConnection {
  type: 'wifi' | 'lan' | 'unknown'
  band?: WifiBand
  ssid?: string
}

export interface WifiPendingConfirm {
  token: string
  expiresAt: number
  remainingSec: number
  isDfs?: boolean
  phase?: 'applying' | 'confirm'
  summary?: string
}

export interface WifiOverviewResponse {
  supported: boolean
  radios: WifiRadioInfo[]
  ssids: WifiSsidInfo[]
  /** Missing on backends that cannot add networks */
  extraNetworks?: {
    max: number
    free: number
    vlan?: { min: number; max: number }
    wanVlan?: { min: number; max: number; parent?: string }
  }
  guest: WifiGuestConfig
  adminConnection?: WifiAdminConnection
  pendingConfirm?: WifiPendingConfirm | null
  warnings?: string[]
}

export interface WifiQrTarget {
  sectionId?: string
  ssid: string
  band: WifiBand
  /** Dual-band extra networks carry both bands so modal and exported cards display both */
  bands?: WifiBand[]
  role: 'primary' | 'guest'
  encryption: WifiEncryption
  hidden?: boolean
  hasPassword: boolean
  password?: string
}

export interface SaveWifiSsidPayload {
  sectionId: string
  ssid: string
  encryption: WifiEncryption
  key?: string
  keepPassword?: boolean
  hidden: boolean
  isolate?: boolean
  enabled: boolean
  txPowerPreset?: WifiTxPowerPreset
  radios?: SaveWifiRadioPayload[]
  skipRollback?: boolean
  force?: boolean
}

export interface SaveWifiNetworkPayload {
  /** Omit to create a new network */
  slot?: number
  ssid: string
  encryption: WifiEncryption
  key?: string
  hidden: boolean
  isolate: boolean
  /** 0 means the main LAN */
  vlanId: number
  /** 'lan_routed' (switch1/eth1 + Ruijie DHCP) or 'wan_bridge' (eth0 L2 passthrough, e.g. MikroTik Hotspot) */
  vlanMode?: WifiVlanMode
  bands: WifiBand[]
  enabled: boolean
  radios?: SaveWifiRadioPayload[]
  skipRollback?: boolean
}

export interface SaveWifiRadioPayload {
  radioId: string
  mode: WifiMode
  channel: number | 'auto'
  bandwidth: WifiChannelWidth
  txPowerPreset?: WifiTxPowerPreset
  skipRollback?: boolean
  force?: boolean
}

export interface SetGuestWifiPayload {
  enabled: boolean
  hidden?: boolean
  ssid: string
  encryption: WifiEncryption
  key?: string
  keepPassword?: boolean
  isolate: boolean
  durationHours: number
  bandwidthCapKbps?: number
  radios?: SaveWifiRadioPayload[]
  skipRollback?: boolean
}

export interface WifiNeighborAp {
  bssid: string
  ssid: string
  hidden?: boolean
  band: WifiBand
  channel: number
  widthMhz: number
  rssiDbm: number
  encryption: string
}

export interface WifiChannelScore {
  channel: number
  dfs?: boolean
  maxWidthMhz: number
  score: number
  neighborCount: number
  overlapCount: number
  maxRssiDbm?: number
  nonOverlapping?: boolean
}

export interface WifiBandScanSummary {
  radioId: string
  band: WifiBand
  status: 'up' | 'disabled'
  configuredChannel: number | 'auto'
  activeChannel: number
  configuredWidth: WifiChannelWidth
  activeWidthMhz: number
  recommendedChannel: number
  recommendedWidth: WifiChannelWidth
  currentScore: number
  recommendedScore: number
  neighborCount: number
  currentNeighborCount: number
  currentMaxRssiDbm?: number
  engine?: string
  channels: WifiChannelScore[]
}

export interface WifiChannelScanResponse {
  ok: boolean
  cached?: boolean
  simulated?: boolean
  cooldownSec?: number
  cooldownRemainingSec?: number
  scannedAt: string
  bands: WifiBandScanSummary[]
  neighbors: WifiNeighborAp[]
  warnings?: string[]
  error?: string
}

export interface ApplyWifiChannelItem {
  radioId: string
  band?: WifiBand
  channel: number | 'auto'
  bandwidth?: WifiChannelWidth
}

export interface ApplyWifiChannelPayload {
  radioId?: string
  band?: WifiBand
  channel?: number | 'auto'
  bandwidth?: WifiChannelWidth
  changes?: ApplyWifiChannelItem[]
  skipRollback?: boolean
}

export interface TrafficQuotaConfig {
  enabled: boolean
  monthlyLimitGb: number
  resetDay: number
  warnPercent: number
  alertEnabled: boolean
  lastAlertCycle?: string
}

export interface WanHourlyPoint {
  hour: string // "00".."23"
  rxBytes: number
  txBytes: number
}

export interface WanDailyPoint {
  date: string
  rxBytes: number
  txBytes: number
}

export interface WanMonthlyPoint {
  month: string
  rxBytes: number
  txBytes: number
}

export interface ClientDirectoryEntry {
  mac: string
  hostname: string
  alias?: string
  icon?: DeviceIconKind
  ip: string
  active: boolean
  trusted?: boolean
  connectionType?: 'wifi' | 'lan'
  band?: string
  port?: number
}

export interface TrafficCycleSummary {
  cycleStart: string
  cycleEnd: string
  daysElapsed: number
  totalDays: number
  todayRxBytes: number
  todayTxBytes: number
  todayTotalBytes: number
  cycleRxBytes: number
  cycleTxBytes: number
  cycleTotalBytes: number
  dailyAvgBytes: number
  projectedBytes: number
  quotaPercent: number
}

export type ClientTrafficPeriod = 'hourly' | 'daily' | 'weekly' | 'monthly'

export interface ClientTrafficEntry {
  mac: string
  hostname: string
  alias?: string
  icon?: DeviceIconKind
  ip: string
  active: boolean
  trusted?: boolean
  connectionType?: 'wifi' | 'lan'
  band?: string
  port?: number
  rxBytes: number
  txBytes: number
  totalBytes: number
  sharePercent: number
}

export interface ClientAccountingMeta {
  engine: string
  offloadDetected: boolean
  offloadType?: string
  offloadNote?: string
  trackedClients: number
  dailyDate: string
  weeklyRange: { start: string; end: string }
  monthlyMonth: string
}

export interface TrafficHistoryResponse {
  source: 'live' | 'fallback'
  wanDevice: string
  updatedAt: string
  lastFlushedAt: string
  quota: TrafficQuotaConfig
  summary: TrafficCycleSummary
  hourlyByDate?: Record<string, WanHourlyPoint[]>
  daily: WanDailyPoint[]
  monthly: WanMonthlyPoint[]
  clients: {
    daily: ClientTrafficEntry[]
    weekly: ClientTrafficEntry[]
    monthly: ClientTrafficEntry[]
  }
  clientDirectory?: Record<string, ClientDirectoryEntry>
  clientsHourly?: Record<string, Record<string, Record<string, [number, number]>>>
  clientsByDate?: Record<string, Record<string, [number, number]>>
  clientsByMonth?: Record<string, Record<string, [number, number]>>
  clientAccounting: ClientAccountingMeta
}

export type BuiltinParentalCategoryId = 'social_video' | 'gaming_portals' | 'streaming' | 'adult_safe'
export type ParentalCategoryId = BuiltinParentalCategoryId | string

export interface ParentalCustomCategory {
  id: string
  label: string
  domains: string[]
}

export interface ParentalClientSchedule {
  id: string
  mac: string
  label: string
  enabled: boolean
  days: number[]
  startTime: string
  endTime: string
  overrideUntil: number
}

export interface ParentalConfig {
  clientSchedules: ParentalClientSchedule[]
  blockedDomains: string[]
  enabledCategories: ParentalCategoryId[]
  domainBlockingEnabled: boolean
  categoryOverrides?: Record<string, string[]>
  customCategories?: ParentalCustomCategory[]
  hiddenCategories?: BuiltinParentalCategoryId[]
}

export interface ParentalClientRuntimeState {
  mac: string
  currentlyBlocked: boolean
  activeRuleIds: string[]
  overrideActive: boolean
  overrideUntil: number
}

export interface ParentalResponse {
  source: 'live' | 'fallback'
  config: ParentalConfig
  localTime: string
  serverTimestamp: number
  activeBlockedMacs: string[]
  clientStates: Record<string, ParentalClientRuntimeState>
  effectiveDomainCount: number
}
