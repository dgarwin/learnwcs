// Reading QR codes from the camera (S13). The browser's own BarcodeDetector
// when it has one (Chrome on Android, Safari 17+), else the zxing library,
// loaded only when needed so it never weighs on the first page load.

export interface Frame {
  data: Uint8ClampedArray
  width: number
  height: number
}

export interface QrDecoder {
  readonly kind: 'native' | 'zxing'
  /** The text of a QR code in view, or null when there isn't one. */
  decode(video: HTMLVideoElement): Promise<string | null>
}

interface DetectedBarcode {
  rawValue: string
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>
}
interface BarcodeDetectorCtor {
  new (opts?: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats?: () => Promise<string[]>
}

async function nativeDetector(): Promise<BarcodeDetectorLike | null> {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const formats = (await Ctor.getSupportedFormats?.()) ?? ['qr_code']
    if (!formats.includes('qr_code')) return null
    return new Ctor({ formats: ['qr_code'] })
  } catch {
    return null
  }
}

/** Grey levels (one byte a pixel) from RGBA pixels. */
export function toLuminance(f: Frame): Uint8ClampedArray {
  const out = new Uint8ClampedArray(f.width * f.height)
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = (f.data[i] * 299 + f.data[i + 1] * 587 + f.data[i + 2] * 114) / 1000
  }
  return out
}

type Zxing = typeof import('@zxing/library')
let zxing: Promise<Zxing> | undefined
const loadZxing = () => (zxing ??= import('@zxing/library'))

/** Decodes one RGBA frame with zxing. Null when no code is found. */
export async function decodeFrame(f: Frame): Promise<string | null> {
  const z = await loadZxing()
  const source = new z.RGBLuminanceSource(toLuminance(f), f.width, f.height)
  const bitmap = new z.BinaryBitmap(new z.HybridBinarizer(source))
  try {
    return new z.QRCodeReader().decode(bitmap).getText()
  } catch {
    // NotFound, checksum or format: nothing readable in this frame.
    return null
  }
}

function grab(video: HTMLVideoElement, canvas: HTMLCanvasElement): Frame | null {
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) return null
  // Plenty for a QR code held up to a phone, and quick to scan.
  const scale = Math.min(1, 640 / Math.max(w, h))
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { data: img.data, width: img.width, height: img.height }
}

/** The best decoder this browser has. */
export async function createDecoder(): Promise<QrDecoder> {
  const native = await nativeDetector()
  if (native) {
    return {
      kind: 'native',
      async decode(video) {
        if (video.readyState < 2) return null
        try {
          const found = await native.detect(video)
          return found[0]?.rawValue ?? null
        } catch {
          return null
        }
      },
    }
  }
  await loadZxing()
  const canvas = document.createElement('canvas')
  return {
    kind: 'zxing',
    async decode(video) {
      const f = grab(video, canvas)
      return f ? decodeFrame(f) : null
    },
  }
}
