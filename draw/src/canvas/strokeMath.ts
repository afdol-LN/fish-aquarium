import type { Bounds, Op, Point, Stroke } from './types'

/** สัดส่วนความหนาต่ำสุดเมื่อกดเบาที่สุด — ไม่ให้เส้นบางจนหายไป */
export const MIN_WIDTH_RATIO = 0.4

/**
 * น้ำหนักของค่าใหม่ในการกรองแรงกด (exponential moving average)
 * ค่าดิบจากปากกามี noise พอสมควร ถ้าเอามาคูณความหนาตรง ๆ เส้นจะกระตุกเป็นปล้อง
 * 0.3 ที่ 120 Hz ให้ time constant ราว 25 ms — ตามมือทัน แต่กรอง noise ออกได้
 */
export const PRESSURE_SMOOTHING = 0.3

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

export function smoothPressure(previous: number, raw: number): number {
  return previous + (clamp01(raw) - previous) * PRESSURE_SMOOTHING
}

/** จุดกึ่งกลาง ใช้เป็นหัว/ท้ายของ quadratic segment เพื่อให้เส้นต่อกันเนียน */
export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2 }
}

export function widthAt(stroke: Stroke, point: Point): number {
  if (!stroke.usePressure) return stroke.width
  return stroke.width * (MIN_WIDTH_RATIO + (1 - MIN_WIDTH_RATIO) * clamp01(point.p))
}

/**
 * กรอบของภาพวาด คำนวณจากพิกัด stroke ตรง ๆ ไม่ต้องสแกน pixel
 *
 * ไม่นับสองอย่าง:
 * - เส้นยางลบ เพราะมันลบ ไม่ได้เพิ่มพื้นที่ภาพ
 * - การเทสี เพราะสีที่เทติดขอบกระดาษจะถูกปฏิเสธไปแล้ว ที่เหลือจึงอยู่ในรูปปิด
 *   ซึ่งกรอบของเส้นที่ล้อมมันไว้ครอบคลุมอยู่แล้วเสมอ
 *
 * คืน null เมื่อยังไม่มีอะไรถูกวาด
 */
export function drawingBounds(ops: Op[], padding = 0): Bounds | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const op of ops) {
    if (op.tool !== 'brush') continue
    const stroke: Stroke = op
    const half = stroke.width / 2
    for (const pt of stroke.points) {
      if (pt.x - half < minX) minX = pt.x - half
      if (pt.y - half < minY) minY = pt.y - half
      if (pt.x + half > maxX) maxX = pt.x + half
      if (pt.y + half > maxY) maxY = pt.y + half
    }
  }

  if (minX === Number.POSITIVE_INFINITY) return null

  return {
    x: minX - padding,
    y: minY - padding,
    w: maxX - minX + padding * 2,
    h: maxY - minY + padding * 2,
  }
}

/** ตัดกรอบไม่ให้เลยขอบกระดาษ */
export function clampBounds(bounds: Bounds, limitW: number, limitH: number): Bounds {
  const x = Math.max(0, bounds.x)
  const y = Math.max(0, bounds.y)
  const right = Math.min(limitW, bounds.x + bounds.w)
  const bottom = Math.min(limitH, bounds.y + bounds.h)
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) }
}
