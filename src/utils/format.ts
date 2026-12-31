export function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d > 0) return `${d}d ${h}h ${m}m ${sec}s`
  if (h > 0) return `${h}h ${m}m ${sec}s`
  return `${m}m ${sec}s`
}

export function formatShortUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function formatMb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`
  }
  return `${Math.round(mb)} MB`
}

export function formatMbps(mbps: number): string {
  if (mbps < 1) {
    return `${Math.round(mbps * 1000)} Kbps`
  }
  return `${mbps.toFixed(1)} Mbps`
}

export function formatBytes(bytes: number, decimals = 2): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  if (safe === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const idx = Math.min(units.length - 1, Math.floor(Math.log(safe) / Math.log(1024)))
  const value = safe / Math.pow(1024, idx)
  const prec = idx === 0 ? 0 : idx <= 1 ? 1 : decimals
  return `${value.toFixed(prec)} ${units[idx]}`
}

export function formatBytesCompact(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  if (safe === 0) return '0'
  const TB = 1024 ** 4
  const GB = 1024 ** 3
  const MB = 1024 ** 2
  if (safe >= TB) return `${(safe / TB).toFixed(1)}T`
  if (safe >= GB) return `${safe >= 100 * GB ? Math.round(safe / GB) : (safe / GB).toFixed(1)}G`
  if (safe >= MB) return `${Math.round(safe / MB)}M`
  return `${Math.round(safe / 1024)}K`
}

export function maskIp(ip: string): string {
  const parts = ip.split('.')
  if (parts.length !== 4) return '•••.•••.•••.•••'
  return `${parts[0]}.${parts[1]}.•••.•••`
}

export function tempStatus(tempC: number): {
  label: string
  tone: 'emerald' | 'amber' | 'rose'
} {
  if (tempC >= 70) return { label: 'Hot', tone: 'rose' }
  if (tempC >= 60) return { label: 'Warm', tone: 'amber' }
  return { label: 'Nominal', tone: 'emerald' }
}
