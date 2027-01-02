import type {
  WifiBand,
  WifiBandScanSummary,
  WifiChannelScanResponse,
  WifiChannelScore,
  WifiChannelWidth,
  WifiNeighborAp,
  WifiRadioInfo,
} from '../types/dashboard'

export const NON_OVERLAPPING_24G = [1, 6, 11] as const
export const DEFAULT_24G_CHANNELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const
export const DEFAULT_5G_CHANNELS = [
  36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149,
  153, 157, 161, 165,
] as const

export function isDfsChannel(ch: number): boolean {
  return (ch >= 52 && ch <= 64) || (ch >= 100 && ch <= 144)
}

export function get5gUniiGroup(ch: number): { id: 'unii1' | 'dfs' | 'unii3'; label: string } {
  if (ch <= 48) return { id: 'unii1', label: 'UNII-1 (36–48)' }
  if (ch <= 144) return { id: 'dfs', label: 'DFS (52–144)' }
  return { id: 'unii3', label: 'UNII-3 (149–165)' }
}

export function rssiWeight(rssiDbm: number): number {
  const clamped = Math.max(-95, Math.min(-30, rssiDbm))
  return Math.pow((clamped + 95) / 65, 1.4)
}

export function rssiQuality(rssiDbm: number): {
  label: 'Strong' | 'Good' | 'Fair' | 'Weak'
  tone: string
  barPercent: number
} {
  const barPercent = Math.max(8, Math.min(100, Math.round(((rssiDbm + 95) / 60) * 100)))
  if (rssiDbm >= -58) {
    return {
      label: 'Strong',
      tone: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      barPercent,
    }
  }
  if (rssiDbm >= -70) {
    return {
      label: 'Good',
      tone: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
      barPercent,
    }
  }
  if (rssiDbm >= -80) {
    return {
      label: 'Fair',
      tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
      barPercent,
    }
  }
  return {
    label: 'Weak',
    tone: 'bg-slate-900/[0.06] text-slate-600 dark:bg-white/10 dark:text-slate-300',
    barPercent,
  }
}

export function congestionTone(score: number): {
  label: 'Clean' | 'Moderate' | 'Congested'
  textClass: string
  pillClass: string
  barFill: string
} {
  if (score <= 30) {
    return {
      label: 'Clean',
      textClass: 'text-emerald-700 dark:text-emerald-300',
      pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      barFill: '#10b981',
    }
  }
  if (score <= 62) {
    return {
      label: 'Moderate',
      textClass: 'text-amber-700 dark:text-amber-300',
      pillClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
      barFill: '#f59e0b',
    }
  }
  return {
    label: 'Congested',
    textClass: 'text-rose-700 dark:text-rose-300',
    pillClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    barFill: '#f43f5e',
  }
}

export function classifyNeighborOverlap(
  neighbor: WifiNeighborAp,
  activeChannel: number
): 'co-channel' | 'overlapping' | 'clear' {
  const delta = Math.abs(neighbor.channel - activeChannel)
  if (delta === 0) return 'co-channel'
  if (neighbor.band === '2.4G') {
    const spread = neighbor.widthMhz >= 40 ? 5 : 3
    return delta <= spread ? 'overlapping' : 'clear'
  }
  if (delta <= 12 && Math.floor((neighbor.channel - 36) / 16) === Math.floor((activeChannel - 36) / 16)) {
    return 'overlapping'
  }
  return 'clear'
}

/**
 * Re-computes per-channel congestion scores and recommendation on the client so toggling
 * "Include DFS channels" or selecting a custom channel width updates instantaneously.
 */
export function evaluateBandRf(
  band: WifiBand,
  radio: WifiRadioInfo | undefined,
  neighbors: WifiNeighborAp[],
  includeDfs: boolean,
  existingSummary?: WifiBandScanSummary
): WifiBandScanSummary {
  const bandNeighbors = neighbors.filter((n) => n.band === band)
  const candidateList: { channel: number; dfs: boolean; maxWidthMhz: number }[] =
    radio && radio.allowedChannels.length > 0
      ? radio.allowedChannels.map((c) => ({
          channel: c.channel,
          dfs: Boolean(c.dfs || (band === '5G' && isDfsChannel(c.channel))),
          maxWidthMhz: c.maxWidthMhz ?? (band === '2.4G' ? 40 : c.channel === 165 ? 20 : 80),
        }))
      : existingSummary && existingSummary.channels.length > 0
        ? existingSummary.channels.map((c) => ({
            channel: c.channel,
            dfs: Boolean(c.dfs || (band === '5G' && isDfsChannel(c.channel))),
            maxWidthMhz: c.maxWidthMhz,
          }))
        : (band === '2.4G' ? DEFAULT_24G_CHANNELS : DEFAULT_5G_CHANNELS).map((ch) => ({
            channel: ch,
            dfs: band === '5G' && isDfsChannel(ch),
            maxWidthMhz: band === '2.4G' ? 40 : ch === 165 ? 20 : 80,
          }))

  const activeChannel =
    radio?.activeChannel ??
    (typeof radio?.channel === 'number' ? radio.channel : undefined) ??
    existingSummary?.activeChannel ??
    (band === '2.4G' ? 6 : 36)
  const configuredChannel = radio?.channel ?? existingSummary?.configuredChannel ?? 'auto'
  const configuredWidth = radio?.bandwidth ?? existingSummary?.configuredWidth ?? 'auto'
  const activeWidthMhz = radio?.activeBandwidthMhz ?? existingSummary?.activeWidthMhz ?? (band === '2.4G' ? 20 : 80)

  const channels: WifiChannelScore[] = []
  let best: WifiChannelScore | null = null

  for (const cand of candidateList) {
    const ch = cand.channel
    let loadSum = 0
    let directN = 0
    let overlapN = 0
    let maxRssi = -100

    for (const n of bandNeighbors) {
      const w = rssiWeight(n.rssiDbm)
      const delta = Math.abs(n.channel - ch)
      let factor = 0
      if (band === '2.4G') {
        const spread = n.widthMhz >= 40 ? 5 : 3
        if (delta === 0) {
          factor = 1.0
          directN++
        } else if (delta <= spread) {
          factor = delta === 1 ? 0.85 : delta === 2 ? 0.65 : delta === 3 ? 0.35 : 0.18
          overlapN++
        }
      } else {
        if (delta === 0) {
          factor = 1.0
          directN++
        } else if (delta <= 12 && Math.floor((n.channel - 36) / 16) === Math.floor((ch - 36) / 16)) {
          factor = 0.5
          overlapN++
        }
      }
      if (factor > 0) {
        loadSum += w * factor
        if (n.rssiDbm > maxRssi) maxRssi = n.rssiDbm
      }
    }

    const isNonOverlap = band === '2.4G' && (ch === 1 || ch === 6 || ch === 11)
    const penalty = band === '2.4G' && !isNonOverlap ? 14 : 0
    const score = Math.min(100, Math.round(loadSum * 32 + penalty))

    const row: WifiChannelScore = {
      channel: ch,
      dfs: cand.dfs,
      maxWidthMhz: cand.maxWidthMhz,
      score,
      neighborCount: directN,
      overlapCount: overlapN,
      maxRssiDbm: maxRssi > -100 ? maxRssi : undefined,
      nonOverlapping: band === '2.4G' ? isNonOverlap : undefined,
    }
    channels.push(row)

    const eligible = band === '2.4G' || !row.dfs || includeDfs
    if (
      eligible &&
      (!best || row.score < best.score || (row.score === best.score && row.channel === activeChannel))
    ) {
      best = row
    }
  }

  const currentRow = channels.find((c) => c.channel === activeChannel)
  const recChannel = best?.channel ?? activeChannel
  const recWidth: WifiChannelWidth = band === '2.4G' ? '20' : recChannel === 165 ? '20' : '80'

  return {
    radioId: radio?.id ?? existingSummary?.radioId ?? (band === '5G' ? 'wifi1' : 'wifi0'),
    band,
    status: radio?.status ?? existingSummary?.status ?? 'up',
    configuredChannel,
    activeChannel,
    configuredWidth,
    activeWidthMhz,
    recommendedChannel: recChannel,
    recommendedWidth: recWidth,
    currentScore: currentRow?.score ?? 0,
    recommendedScore: best?.score ?? 0,
    neighborCount: bandNeighbors.length,
    currentNeighborCount: currentRow?.neighborCount ?? 0,
    currentMaxRssiDbm: currentRow?.maxRssiDbm,
    engine: existingSummary?.engine,
    channels,
  }
}

/** Realistic simulated RF scan based on the router's actual live radios (for UI preview before backend deploy) */
export function buildSimulatedChannelScan(radios: WifiRadioInfo[]): WifiChannelScanResponse {
  const r24 = radios.find((r) => r.band === '2.4G')
  const r5 = radios.find((r) => r.band === '5G')
  const cur24 = r24?.activeChannel ?? (typeof r24?.channel === 'number' ? r24.channel : 6)
  const cur5 = r5?.activeChannel ?? (typeof r5?.channel === 'number' ? r5.channel : 149)

  const neighbors: WifiNeighborAp[] = [
    { bssid: 'C8:3A:35:41:A2:10', ssid: 'IndiHome-88F2', band: '2.4G', channel: cur24, widthMhz: 20, rssiDbm: -54, encryption: 'WPA2' },
    { bssid: 'E4:C3:2A:19:08:7C', ssid: 'BiznetHome_2.4G', band: '2.4G', channel: cur24, widthMhz: 40, rssiDbm: -61, encryption: 'WPA2/WPA3' },
    { bssid: 'AC:84:C6:77:12:41', ssid: 'TP-Link_4B90', band: '2.4G', channel: cur24 === 6 ? 5 : 6, widthMhz: 20, rssiDbm: -66, encryption: 'WPA2' },
    { bssid: '50:C7:BF:22:91:04', ssid: '', hidden: true, band: '2.4G', channel: cur24, widthMhz: 20, rssiDbm: -71, encryption: 'WPA2' },
    { bssid: '98:DA:C4:10:6E:55', ssid: 'MyRepublic-Lt2', band: '2.4G', channel: 1, widthMhz: 20, rssiDbm: -63, encryption: 'WPA2' },
    { bssid: 'D8:0D:17:88:3F:20', ssid: 'Kos_Putra_WiFi', band: '2.4G', channel: 1, widthMhz: 40, rssiDbm: -73, encryption: 'WPA/WPA2' },
    { bssid: 'B0:95:75:31:5A:9E', ssid: 'Studio-Guest', band: '2.4G', channel: cur24 === 11 ? 6 : 11, widthMhz: 20, rssiDbm: -84, encryption: 'Open' },
    { bssid: 'E4:C3:2A:19:08:7D', ssid: 'BiznetHome_5G', band: '5G', channel: cur5, widthMhz: 80, rssiDbm: -59, encryption: 'WPA2/WPA3' },
    { bssid: 'C8:3A:35:41:A2:11', ssid: 'IndiHome-88F2-5G', band: '5G', channel: cur5, widthMhz: 80, rssiDbm: -67, encryption: 'WPA2' },
    { bssid: 'AC:84:C6:77:12:42', ssid: 'TP-Link_4B90_5G', band: '5G', channel: cur5 === 161 ? 149 : 161, widthMhz: 80, rssiDbm: -72, encryption: 'WPA2' },
    { bssid: '74:DA:88:44:9B:12', ssid: 'Office-5GHz', band: '5G', channel: cur5 === 36 ? 149 : 36, widthMhz: 40, rssiDbm: -83, encryption: 'WPA3' },
    { bssid: '3C:84:6A:55:21:08', ssid: 'Apartment-5G-DFS', band: '5G', channel: 52, widthMhz: 80, rssiDbm: -78, encryption: 'WPA2' },
  ]

  const bands: WifiBandScanSummary[] = [
    evaluateBandRf('2.4G', r24, neighbors, false),
    evaluateBandRf('5G', r5, neighbors, false),
  ]

  return {
    ok: true,
    simulated: true,
    cached: false,
    cooldownSec: 15,
    cooldownRemainingSec: 0,
    scannedAt: new Date().toISOString(),
    bands,
    neighbors,
    warnings: ['Preview mode using simulated neighbor AP data. Deploy the updated backend to run live scans on your RG-MA3063.'],
  }
}
