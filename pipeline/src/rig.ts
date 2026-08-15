import type { Mask, Rig } from './types'

/**
 * ต่ำกว่านี้ถือเป็นขอบที่ถูก antialias ไม่ใช่ตัวปลา
 * ถ้านับรอยจางด้วย เศษที่หลุดอยู่ไกล ๆ จะดึงแกนหลักให้เอียงผิดทั้งตัว
 */
const ALPHA_THRESHOLD = 16

/** น้อยกว่านี้หาแกนไม่ได้อย่างมีความหมาย */
const MIN_PIXELS = 32

/** ต่ำกว่านี้ถือว่าเป็นรูปทรงกลม เช่น แมงกะพรุน ปลาปักเป้า */
const UNDULATE_THRESHOLD = 1.4

const DEFAULT_BONES = 5

export interface AutoRigOptions {
  /** ทิศที่เด็กบอกว่าปลาหันหน้าไป — แทนลูกศรบนกระดาษของสเปค v2 */
  facing: 'left' | 'right'
  bones?: number
}

/**
 * สร้าง rig จาก silhouette โดยไม่ต้องรู้ว่าเป็นสัตว์อะไร
 *
 * **ฟังก์ชันนี้ไม่มีทาง throw** ทุกความล้มเหลวตกไป profile 'drift' เสมอ
 * ปลาที่เลื่อนเฉย ๆ ยังดีกว่าปลาที่ไม่ขึ้นจอ — เด็กแยกไม่ออกว่าตัวไหน deform
 * แต่แยกออกทันทีว่าปลาตัวเองไม่อยู่บนจอ
 */
export function autoRig(mask: Mask, options: AutoRigOptions): Rig {
  const bones = Math.max(1, Math.floor(options.bones ?? DEFAULT_BONES))
  const moments = accumulate(mask)
  if (moments.n < MIN_PIXELS) return driftRig(mask, bones, options.facing)

  const { n, sx, sy, sxx, syy, sxy } = moments
  const cx = sx / n
  const cy = sy / n
  const vxx = sxx / n - cx * cx
  const vyy = syy / n - cy * cy
  const vxy = sxy / n - cx * cy

  // eigen ของเมทริกซ์ 2×2 สมมาตรมีสูตรปิด ไม่ต้องลง lib เชิงเส้นทั้งก้อนมาเพื่อบรรทัดเดียว
  const trace = vxx + vyy
  const det = vxx * vyy - vxy * vxy
  const root = Math.sqrt(Math.max(trace * trace / 4 - det, 0))
  const major = trace / 2 + root
  const minor = trace / 2 - root
  if (!(major > 0) || !Number.isFinite(major)) return driftRig(mask, bones, options.facing)

  const axis = majorAxis(vxx, vyy, vxy, major)
  orient(axis, options.facing)

  const span = projectionSpan(mask, cx, cy, axis)
  const length = span.max - span.min
  if (!(length > 0)) return driftRig(mask, bones, options.facing)

  const elongation = Math.sqrt(major / Math.max(minor, 1e-6))

  return {
    version: 1,
    profile: elongation >= UNDULATE_THRESHOLD ? 'undulate' : 'pulse',
    angle: Math.atan2(axis.y, axis.x),
    elongation,
    joints: chain(cx, cy, axis, span.max, length, bones),
    amplitude: clamp(0.05 * elongation, 0.04, 0.16),
  }
}

interface Vec {
  x: number
  y: number
}

interface Moments {
  n: number
  sx: number
  sy: number
  sxx: number
  syy: number
  sxy: number
}

/**
 * วนรอบเดียวเก็บผลรวมที่ PCA ต้องใช้ โดยไม่สร้าง array ของจุด
 * ภาพ export ที่ EXPORT_SCALE = 2 มี pixel เป็นล้าน ถ้าสร้าง array ก่อน
 * จะกิน RAM เป็นสิบ MB บน iPad โดยไม่ได้อะไรเพิ่ม
 */
function accumulate(mask: Mask): Moments {
  const { data, width, height } = mask
  let n = 0
  let sx = 0
  let sy = 0
  let sxx = 0
  let syy = 0
  let sxy = 0

  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] <= ALPHA_THRESHOLD) continue
      n++
      sx += x
      sy += y
      sxx += x * x
      syy += y * y
      sxy += x * y
    }
  }

  return { n, sx, sy, sxx, syy, sxy }
}

/**
 * eigenvector ของค่า eigen ที่ใหญ่กว่า
 *
 * (A − λI)v = 0 ให้คำตอบสองรูปที่สมมูลกัน คือ (λ−vyy, vxy) กับ (vxy, λ−vxx)
 * ต้องเลือกอันที่ยาวกว่า เพราะอีกอันยุบเป็นศูนย์ได้เมื่อรูปทรงเกือบกลม
 * แล้ว normalize ตัวที่ยุบจะได้ NaN
 */
function majorAxis(vxx: number, vyy: number, vxy: number, major: number): Vec {
  const candidates: Vec[] = [
    { x: major - vyy, y: vxy },
    { x: vxy, y: major - vxx },
  ]
  const best = candidates[0]
  const other = candidates[1]
  const pick = Math.hypot(other.x, other.y) > Math.hypot(best.x, best.y) ? other : best

  const len = Math.hypot(pick.x, pick.y)
  if (!(len > 1e-9)) return { x: 1, y: 0 }
  return { x: pick.x / len, y: pick.y / len }
}

/** กลับทิศแกนให้ชี้จากหางไปหัว ตามที่เด็กบอก */
function orient(axis: Vec, facing: 'left' | 'right'): void {
  const want = facing === 'right' ? 1 : -1

  // ปลาที่วาดตั้งฉากขึ้นลง แกนแทบไม่มีองค์ประกอบแนวนอนให้เทียบกับ facing
  // กรณีนั้นให้หัวชี้ขึ้น (y ติดลบคือขึ้นในระบบพิกัดภาพ) ซึ่งตรงกับที่คนวาดสัตว์ตั้งตรง
  const flip = Math.abs(axis.x) > 1e-6 ? Math.sign(axis.x) !== want : axis.y > 0
  if (flip) {
    axis.x = -axis.x
    axis.y = -axis.y
  }
}

/** ช่วง projection ของ pixel ทั้งหมดบนแกน — ความยาวจริงของสิ่งที่วาด ไม่ใช่ค่าประมาณจาก variance */
function projectionSpan(mask: Mask, cx: number, cy: number, axis: Vec): { min: number; max: number } {
  const { data, width, height } = mask
  let min = Infinity
  let max = -Infinity

  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] <= ALPHA_THRESHOLD) continue
      const t = (x - cx) * axis.x + (y - cy) * axis.y
      if (t < min) min = t
      if (t > max) max = t
    }
  }

  return { min, max }
}

/** วาง joint ห่างเท่า ๆ กันจากหัวไปหาง */
function chain(cx: number, cy: number, axis: Vec, head: number, length: number, bones: number): [number, number][] {
  const step = length / bones
  const joints: [number, number][] = []
  for (let i = 0; i <= bones; i++) {
    const t = head - i * step
    joints.push([cx + axis.x * t, cy + axis.y * t])
  }
  return joints
}

/**
 * ทางออกเมื่อหาแกนไม่ได้ — ยังคืน rig ที่ฝั่งจอใช้ได้จริง
 * ฝั่งจอจะเลื่อนกับโยกขึ้นลงอย่างเดียว ไม่ deform
 */
function driftRig(mask: Mask, bones: number, facing: 'left' | 'right'): Rig {
  const axis: Vec = { x: facing === 'right' ? 1 : -1, y: 0 }
  const cx = mask.width / 2
  const cy = mask.height / 2
  const length = Math.max(mask.width, 1)

  return {
    version: 1,
    profile: 'drift',
    angle: Math.atan2(axis.y, axis.x),
    elongation: 1,
    joints: chain(cx, cy, axis, length / 2, length, bones),
    amplitude: 0.04,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}
