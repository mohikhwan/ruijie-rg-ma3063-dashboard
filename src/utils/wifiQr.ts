import type { WifiBand, WifiEncryption } from '../types/dashboard'

export type WifiQrSecurityType = 'WPA' | 'WEP' | 'nopass'

export interface WifiQrPayloadInput {
  ssid: string
  password?: string
  encryption?: WifiEncryption | string
  hidden?: boolean
}

export interface QrMatrixResult {
  version: number
  size: number
  mask: number
  byteLength: number
  modules: boolean[][]
}

export interface WifiQrCardMeta {
  ssid: string
  band?: WifiBand
  bands?: WifiBand[]
  role?: 'primary' | 'guest'
  encryption?: WifiEncryption | string
  hidden?: boolean
}

export function formatWifiQrBandLabel(meta: Pick<WifiQrCardMeta, 'role' | 'band' | 'bands'>): string {
  if (meta.role === 'guest') return 'Guest · 2.4 GHz'
  const list = meta.bands && meta.bands.length > 0 ? [...new Set(meta.bands)] : meta.band ? [meta.band] : []
  if (list.length > 1) {
    return list.map((b) => (b === '5G' ? '5 GHz' : '2.4 GHz')).join(' + ')
  }
  if (list.length === 1) {
    return list[0] === '5G' ? '5 GHz' : '2.4 GHz'
  }
  return ''
}

export class QrCapacityError extends Error {
  readonly byteLength: number
  readonly maxBytes: number

  constructor(byteLength: number, maxBytes: number) {
    super(`QR payload is too large (${byteLength} bytes; maximum supported is ${maxBytes} bytes).`)
    this.name = 'QrCapacityError'
    this.byteLength = byteLength
    this.maxBytes = maxBytes
  }
}

interface VersionSpec {
  version: number
  totalData: number
  ecPerBlock: number
  g1Blocks: number
  g1Data: number
  g2Blocks: number
  g2Data: number
  alignment: readonly number[]
}

// ISO/IEC 18004 ECC Level M parameters for Versions 1-14 (up to 362 UTF-8 bytes)
const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, totalData: 16, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, alignment: [] },
  { version: 2, totalData: 28, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, alignment: [6, 18] },
  { version: 3, totalData: 44, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, alignment: [6, 22] },
  { version: 4, totalData: 64, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, alignment: [6, 26] },
  { version: 5, totalData: 86, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, alignment: [6, 30] },
  { version: 6, totalData: 108, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, alignment: [6, 34] },
  { version: 7, totalData: 124, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, alignment: [6, 22, 38] },
  { version: 8, totalData: 154, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, alignment: [6, 24, 42] },
  { version: 9, totalData: 182, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, alignment: [6, 26, 46] },
  { version: 10, totalData: 216, ecPerBlock: 26, g1Blocks: 4, g1Data: 43, g2Blocks: 1, g2Data: 44, alignment: [6, 28, 50] },
  { version: 11, totalData: 254, ecPerBlock: 30, g1Blocks: 1, g1Data: 50, g2Blocks: 4, g2Data: 51, alignment: [6, 30, 54] },
  { version: 12, totalData: 290, ecPerBlock: 22, g1Blocks: 6, g1Data: 36, g2Blocks: 2, g2Data: 37, alignment: [6, 32, 58] },
  { version: 13, totalData: 334, ecPerBlock: 22, g1Blocks: 8, g1Data: 37, g2Blocks: 1, g2Data: 38, alignment: [6, 34, 62] },
  { version: 14, totalData: 365, ecPerBlock: 24, g1Blocks: 4, g1Data: 40, g2Blocks: 5, g2Data: 41, alignment: [6, 26, 46, 66] },
]

export const QR_MAX_PAYLOAD_BYTES = 362
export const DEFAULT_QUIET_ZONE = 4

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let val = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = val
    GF_LOG[val] = i
    val <<= 1
    if (val & 0x100) val ^= 0x11d
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function rsComputeEcc(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen)
  const rem = new Uint8Array(ecLen)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor)
    }
    rem[ecLen - 1] = gfMul(gen[ecLen], factor)
  }
  return rem
}

export function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

export function escapeWifiQrField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1')
}

export function resolveWifiQrSecurity(
  encryption?: WifiEncryption | string,
  password?: string
): WifiQrSecurityType {
  const enc = (encryption ?? '').toLowerCase()
  if (enc === 'none' || enc === 'nopass' || enc === 'open' || !password) {
    return 'nopass'
  }
  if (enc.startsWith('wep')) {
    return 'WEP'
  }
  return 'WPA'
}

export function formatWifiEncryptionLabel(encryption?: WifiEncryption | string): string {
  const enc = (encryption ?? '').toLowerCase()
  if (!enc || enc === 'none' || enc === 'nopass' || enc === 'open') return 'Open'
  if (enc === 'sae-mixed') return 'WPA2 / WPA3'
  if (enc === 'sae') return 'WPA3-SAE'
  if (enc === 'psk2' || enc === 'psk2+ccmp' || enc === 'psk2+aes') return 'WPA2-PSK'
  if (enc === 'psk-mixed') return 'WPA / WPA2'
  if (enc.startsWith('wep')) return 'WEP'
  return encryption ?? 'WPA2-PSK'
}

export function buildWifiQrPayload(input: WifiQrPayloadInput): string {
  if (!input.ssid || input.ssid.length === 0) {
    throw new Error('SSID is required to generate a Wi-Fi QR code.')
  }
  const security = resolveWifiQrSecurity(input.encryption, input.password)
  const parts = [`T:${security}`, `S:${escapeWifiQrField(input.ssid)}`]
  if (security !== 'nopass' && input.password) {
    parts.push(`P:${escapeWifiQrField(input.password)}`)
  }
  if (input.hidden) {
    parts.push('H:true')
  }
  return `WIFI:${parts.join(';')};;`
}

function maxByteCapacity(spec: VersionSpec): number {
  const headerOverhead = spec.version <= 9 ? 2 : 3
  return spec.totalData - headerOverhead
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    if (byteLength <= maxByteCapacity(spec)) {
      return spec
    }
  }
  throw new QrCapacityError(byteLength, QR_MAX_PAYLOAD_BYTES)
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = []
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1)
    }
  }

  // Byte mode indicator (0100) + character count (8 bits for V1-9, 16 bits for V10+)
  pushBits(0b0100, 4)
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16)
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8)
  }

  const maxBits = spec.totalData * 8
  const terminatorLen = Math.min(4, maxBits - bits.length)
  for (let i = 0; i < terminatorLen; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const codewords = new Uint8Array(spec.totalData)
  let cwIndex = 0
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i + b]
    }
    codewords[cwIndex++] = byte
  }

  const padBytes = [0xec, 0x11]
  let padIdx = 0
  while (cwIndex < spec.totalData) {
    codewords[cwIndex++] = padBytes[padIdx]
    padIdx ^= 1
  }

  return codewords
}

function buildFinalBitStream(dataCodewords: Uint8Array, spec: VersionSpec): number[] {
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0

  for (let i = 0; i < spec.g1Blocks; i++) {
    const block = dataCodewords.slice(offset, offset + spec.g1Data)
    offset += spec.g1Data
    dataBlocks.push(block)
    ecBlocks.push(rsComputeEcc(block, spec.ecPerBlock))
  }
  for (let i = 0; i < spec.g2Blocks; i++) {
    const block = dataCodewords.slice(offset, offset + spec.g2Data)
    offset += spec.g2Data
    dataBlocks.push(block)
    ecBlocks.push(rsComputeEcc(block, spec.ecPerBlock))
  }

  const maxDataLen = Math.max(spec.g1Data, spec.g2Data)
  const interleaved: number[] = []
  for (let col = 0; col < maxDataLen; col++) {
    for (const block of dataBlocks) {
      if (col < block.length) interleaved.push(block[col])
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const block of ecBlocks) {
      interleaved.push(block[col])
    }
  }

  const bitStream: number[] = []
  for (const byte of interleaved) {
    for (let bit = 7; bit >= 0; bit--) {
      bitStream.push((byte >>> bit) & 1)
    }
  }
  return bitStream
}

function computeFormatBits(mask: number): number {
  // ECC Level M = 00
  const data = mask & 0x7
  let rem = data << 10
  for (let i = 4; i >= 0; i--) {
    if (rem & (1 << (i + 10))) {
      rem ^= 0x537 << i
    }
  }
  return ((data << 10) | rem) ^ 0x5412
}

function computeVersionBits(version: number): number {
  let rem = version << 12
  for (let i = 5; i >= 0; i--) {
    if (rem & (1 << (i + 12))) {
      rem ^= 0x1f25 << i
    }
  }
  return (version << 12) | rem
}

function createBaseMatrix(spec: VersionSpec): { modules: boolean[][]; isFunction: boolean[][] } {
  const size = spec.version * 4 + 17
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    modules[r][c] = dark
    isFunction[r][c] = true
  }

  // Finder patterns + 1-module white separator
  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = top + dy
        const c = left + dx
        if (r < 0 || r >= size || c < 0 || c >= size) continue
        const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6
        const inBorder = inOuter && (dy === 0 || dy === 6 || dx === 0 || dx === 6)
        const inCenter = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4
        setFunc(r, c, inBorder || inCenter)
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Alignment patterns (skip corners overlapping finders)
  const align = spec.alignment
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === align.length - 1) ||
        (i === align.length - 1 && j === 0)
      ) {
        continue
      }
      const cr = align[i]
      const cc = align[j]
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dy), Math.abs(dx))
          setFunc(cr + dy, cc + dx, dist !== 1)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0)
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0)
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false)
      setFunc(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false)
  }
  for (let i = 0; i < 7; i++) {
    setFunc(size - 1 - i, 8, false)
  }
  setFunc(4 * spec.version + 9, 8, true)

  // Version info areas for Version >= 7
  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version)
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >>> i) & 1) === 1
      const a = Math.floor(i / 3)
      const b = size - 11 + (i % 3)
      setFunc(a, b, dark)
      setFunc(b, a, dark)
    }
  }

  return { modules, isFunction }
}

function writeFormatInfo(modules: boolean[][], mask: number): void {
  const size = modules.length
  const bits = computeFormatBits(mask)
  const bit = (i: number) => ((bits >>> i) & 1) === 1

  // Top-left copy (bit 14 -> bit 0)
  for (let i = 0; i <= 5; i++) modules[8][i] = bit(14 - i)
  modules[8][7] = bit(8)
  modules[8][8] = bit(7)
  modules[7][8] = bit(6)
  for (let i = 0; i <= 5; i++) modules[5 - i][8] = bit(5 - i)

  // Bottom-left & top-right copy
  for (let i = 0; i < 7; i++) modules[size - 1 - i][8] = bit(14 - i)
  for (let i = 0; i < 8; i++) modules[8][size - 8 + i] = bit(7 - i)
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0
    case 1:
      return r % 2 === 0
    case 2:
      return c % 3 === 0
    case 3:
      return (r + c) % 3 === 0
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  }
}

function placeDataModules(
  modules: boolean[][],
  isFunction: boolean[][],
  bitStream: number[]
): void {
  const size = modules.length
  let bitIdx = 0
  let upward = true

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx
        if (!isFunction[r][c]) {
          modules[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx] === 1 : false
          bitIdx++
        }
      }
    }
    upward = !upward
  }
}

function calculatePenalty(modules: boolean[][]): number {
  const size = modules.length
  let penalty = 0

  // Rule 1: Runs of >= 5 same-colored modules in rows and columns
  const scoreLine = (getter: (i: number) => boolean) => {
    let runColor = getter(0)
    let runLen = 1
    for (let i = 1; i < size; i++) {
      const cur = getter(i)
      if (cur === runColor) {
        runLen++
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5)
        runColor = cur
        runLen = 1
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5)
  }

  for (let r = 0; r < size; r++) {
    scoreLine((c) => modules[r][c])
  }
  for (let c = 0; c < size; c++) {
    scoreLine((r) => modules[r][c])
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c]
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns preceded or followed by 4 light modules
  const isPattern = (arr: boolean[], start: number): boolean => {
    const p1 =
      arr[start] &&
      !arr[start + 1] &&
      arr[start + 2] &&
      arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      !arr[start + 7] &&
      !arr[start + 8] &&
      !arr[start + 9] &&
      !arr[start + 10]
    const p2 =
      !arr[start] &&
      !arr[start + 1] &&
      !arr[start + 2] &&
      !arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      arr[start + 7] &&
      arr[start + 8] &&
      !arr[start + 9] &&
      arr[start + 10]
    return p1 || p2
  }

  for (let r = 0; r < size; r++) {
    const row = modules[r]
    for (let c = 0; c <= size - 11; c++) {
      if (isPattern(row, c)) penalty += 40
    }
  }
  const colArr = new Array<boolean>(size)
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) colArr[r] = modules[r][c]
    for (let r = 0; r <= size - 11; r++) {
      if (isPattern(colArr, r)) penalty += 40
    }
  }

  // Rule 4: Dark/light balance
  let darkCount = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++
    }
  }
  const total = size * size
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total)
  penalty += k * 10

  return penalty
}

export function encodeQrMatrix(text: string): QrMatrixResult {
  const bytes = utf8ToBytes(text)
  const spec = selectVersion(bytes.length)
  const dataCodewords = encodeDataCodewords(bytes, spec)
  const bitStream = buildFinalBitStream(dataCodewords, spec)

  const { modules: baseModules, isFunction } = createBaseMatrix(spec)
  placeDataModules(baseModules, isFunction, bitStream)

  let bestMask = 0
  let bestPenalty = Number.POSITIVE_INFINITY
  let bestModules = baseModules

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!isFunction[r][c] && maskCondition(mask, r, c) ? !val : val))
    )
    writeFormatInfo(candidate, mask)
    const score = calculatePenalty(candidate)
    if (score < bestPenalty) {
      bestPenalty = score
      bestMask = mask
      bestModules = candidate
    }
  }

  return {
    version: spec.version,
    size: bestModules.length,
    mask: bestMask,
    byteLength: bytes.length,
    modules: bestModules,
  }
}

export function encodeWifiQr(input: WifiQrPayloadInput): {
  payload: string
  qr: QrMatrixResult
} {
  const payload = buildWifiQrPayload(input)
  const qr = encodeQrMatrix(payload)
  return { payload, qr }
}

export function buildQrPathData(modules: boolean[][], quietZone = DEFAULT_QUIET_ZONE): string {
  const parts: string[] = []
  for (let r = 0; r < modules.length; r++) {
    const row = modules[r]
    let c = 0
    while (c < row.length) {
      if (!row[c]) {
        c++
        continue
      }
      const start = c
      while (c < row.length && row[c]) c++
      const width = c - start
      parts.push(`M${start + quietZone} ${r + quietZone}h${width}v1h-${width}z`)
    }
  }
  return parts.join('')
}

export function renderQrSvg(
  qr: QrMatrixResult,
  options: { quietZone?: number; fgColor?: string; bgColor?: string; title?: string } = {}
): string {
  const quietZone = options.quietZone ?? DEFAULT_QUIET_ZONE
  const fg = options.fgColor ?? '#000000'
  const bg = options.bgColor ?? '#ffffff'
  const total = qr.size + quietZone * 2
  const pathData = buildQrPathData(qr.modules, quietZone)
  const titleTag = options.title ? `<title>${escapeXml(options.title)}</title>` : ''

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" shape-rendering="crispEdges">`,
    titleTag,
    `<rect width="${total}" height="${total}" fill="${bg}"/>`,
    `<path fill="${fg}" d="${pathData}"/>`,
    '</svg>',
  ].join('')
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function sanitizeQrFilename(ssid: string, ext: 'svg' | 'png'): string {
  const slug = ssid
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `wifi-qr-${slug || 'network'}.${ext}`
}

export function buildWifiQrCardSvg(qr: QrMatrixResult, meta: WifiQrCardMeta): string {
  const quietZone = DEFAULT_QUIET_ZONE
  const totalModules = qr.size + quietZone * 2
  const qrDisplaySize = 320
  const cardWidth = 420
  const cardHeight = 500
  const qrX = (cardWidth - qrDisplaySize) / 2
  const qrY = 92
  const scale = qrDisplaySize / totalModules
  const pathData = buildQrPathData(qr.modules, quietZone)

  const formattedBand = formatWifiQrBandLabel(meta)
  const bandLabel = meta.role === 'guest' ? 'Guest Wi-Fi · 2.4 GHz' : formattedBand ? `Wi-Fi · ${formattedBand}` : 'Wi-Fi Network'
  const secLabel = formatWifiEncryptionLabel(meta.encryption)
  const subtitle = `${bandLabel} · ${secLabel}${meta.hidden ? ' · Hidden' : ''}`

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cardWidth}" height="${cardHeight}" viewBox="0 0 ${cardWidth} ${cardHeight}">`,
    `<rect width="${cardWidth}" height="${cardHeight}" rx="28" fill="#ffffff"/>`,
    `<rect x="1" y="1" width="${cardWidth - 2}" height="${cardHeight - 2}" rx="27" fill="none" stroke="#e2e8f0" stroke-width="2"/>`,
    `<text x="${cardWidth / 2}" y="46" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="22" font-weight="700" fill="#0f172a">${escapeXml(meta.ssid)}</text>`,
    `<text x="${cardWidth / 2}" y="70" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="12" font-weight="600" fill="#64748b">${escapeXml(subtitle)}</text>`,
    `<g transform="translate(${qrX}, ${qrY}) scale(${scale})" shape-rendering="crispEdges">`,
    `<rect width="${totalModules}" height="${totalModules}" fill="#ffffff"/>`,
    `<path fill="#000000" d="${pathData}"/>`,
    '</g>',
    `<text x="${cardWidth / 2}" y="446" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="13" font-weight="500" fill="#475569">Point your phone camera at this QR code to connect</text>`,
    `<text x="${cardWidth / 2}" y="470" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="11" fill="#94a3b8">Ruijie RG-MA3063 Dashboard</text>`,
    '</svg>',
  ].join('')
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadWifiQrSvg(qr: QrMatrixResult, meta: WifiQrCardMeta): void {
  const svg = buildWifiQrCardSvg(qr, meta)
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  triggerBlobDownload(blob, sanitizeQrFilename(meta.ssid, 'svg'))
}

export async function downloadWifiQrPng(qr: QrMatrixResult, meta: WifiQrCardMeta): Promise<boolean> {
  const quietZone = DEFAULT_QUIET_ZONE
  const totalModules = qr.size + quietZone * 2
  const modulePx = Math.max(8, Math.floor(640 / totalModules))
  const qrPx = totalModules * modulePx
  const paddingX = 96
  const headerH = 160
  const footerH = 120
  const width = qrPx + paddingX * 2
  const height = headerH + qrPx + footerH

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  // Pure white high-contrast card background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, width - 4, height - 4)

  // Header text (never includes password)
  ctx.fillStyle = '#0f172a'
  ctx.font = '700 40px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(meta.ssid, width / 2, 76, width - 80)

  const formattedBand = formatWifiQrBandLabel(meta)
  const bandLabel = meta.role === 'guest' ? 'Guest Wi-Fi · 2.4 GHz' : formattedBand ? `Wi-Fi · ${formattedBand}` : 'Wi-Fi Network'
  const secLabel = formatWifiEncryptionLabel(meta.encryption)
  const subtitle = `${bandLabel} · ${secLabel}${meta.hidden ? ' · Hidden' : ''}`
  ctx.fillStyle = '#64748b'
  ctx.font = '600 22px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(subtitle, width / 2, 122, width - 80)

  // Crisp pixel-aligned QR modules with full quiet zone
  const startX = paddingX + quietZone * modulePx
  const startY = headerH + quietZone * modulePx
  ctx.fillStyle = '#000000'
  for (let r = 0; r < qr.size; r++) {
    const row = qr.modules[r]
    for (let c = 0; c < qr.size; c++) {
      if (row[c]) {
        ctx.fillRect(startX + c * modulePx, startY + r * modulePx, modulePx, modulePx)
      }
    }
  }

  // Footer
  ctx.fillStyle = '#475569'
  ctx.font = '500 24px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('Scan with your phone camera to connect', width / 2, headerH + qrPx + 52, width - 80)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '500 20px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('Ruijie RG-MA3063 Dashboard', width / 2, headerH + qrPx + 90, width - 80)

  return new Promise<boolean>((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false)
        return
      }
      triggerBlobDownload(blob, sanitizeQrFilename(meta.ssid, 'png'))
      resolve(true)
    }, 'image/png')
  })
}
