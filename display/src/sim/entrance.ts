export interface Bounds {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export interface Path {
  from: Point
  to: Point
}

/** วินาทีที่ปลาใหม่ใช้ว่ายเข้ามาก่อนเข้าฝูง — เท่ากับเวลาที่ป้ายชื่อลอยอยู่ */
export const ENTRANCE_SECONDS = 5

/** ระยะที่จุดออกตัวอยู่พ้นขอบจอ คิดเป็นสัดส่วนของด้านนั้น */
const OFFSCREEN = 0.12

export function spawnPath(bounds: Bounds, random: () => number): Path {
  const { width, height } = bounds
  const side = Math.min(3, Math.floor(random() * 4))
  const along = random()

  const from =
    side === 0
      ? { x: -width * OFFSCREEN, y: height * along }
      : side === 1
        ? { x: width * (1 + OFFSCREEN), y: height * along }
        : side === 2
          ? { x: width * along, y: -height * OFFSCREEN }
          : { x: width * along, y: height * (1 + OFFSCREEN) }

  // หยุดแถวกลางจอ ไม่ใช่ชิดขอบ — เด็กที่วิ่งมาดูต้องเห็นปลาตัวเองชัด ๆ
  // ก่อนที่มันจะหายเข้าไปในฝูง
  return {
    from,
    to: {
      x: width * (0.25 + random() * 0.5),
      y: height * (0.25 + random() * 0.5),
    },
  }
}

/**
 * ตำแหน่งและความเร็วระหว่างว่ายเข้าฉาก
 *
 * ผ่อนแรงตอนท้าย (ease-out) เพื่อให้ความเร็วลดลงจนเกือบนิ่งพอดีกับจังหวะที่ถูกส่ง
 * เข้าระบบฝูง ถ้าวิ่งด้วยความเร็วคงที่แล้วตัดเข้าฝูงทันที ปลาจะกระตุกให้เห็น
 */
export function pointAt(path: Path, elapsed: number): Point & { vx: number; vy: number } {
  const t = clamp01(elapsed / ENTRANCE_SECONDS)
  const eased = 1 - Math.pow(1 - t, 3)
  const dx = path.to.x - path.from.x
  const dy = path.to.y - path.from.y

  // อนุพันธ์ของ ease-out cubic — ความเร็วจริงในหน่วยต่อวินาที
  const rate = (3 * Math.pow(1 - t, 2)) / ENTRANCE_SECONDS

  return {
    x: path.from.x + dx * eased,
    y: path.from.y + dy * eased,
    vx: dx * rate,
    vy: dy * rate,
  }
}

/**
 * ทางออกเมื่อจอเต็มหรือปลาถูกซ่อน — ว่ายออกทางขอบที่ใกล้ที่สุด
 *
 * ที่ไม่ให้จางหายไปเฉย ๆ เพราะถ้ามันเกิดต่อหน้าเด็กที่เพิ่งวาด เด็กจะเห็นปลาตัวเอง
 * หายไปกับตา · ว่ายออกดูเป็นธรรมชาติเหมือนปลาว่ายผ่านไป
 */
export function exitPath(from: Point, bounds: Bounds): Path {
  const { width, height } = bounds
  const gaps = [
    { distance: from.x, to: { x: -width * OFFSCREEN, y: from.y } },
    { distance: width - from.x, to: { x: width * (1 + OFFSCREEN), y: from.y } },
    { distance: from.y, to: { x: from.x, y: -height * OFFSCREEN } },
    { distance: height - from.y, to: { x: from.x, y: height * (1 + OFFSCREEN) } },
  ]

  const nearest = gaps.reduce((best, gap) => (gap.distance < best.distance ? gap : best))
  return { from, to: nearest.to }
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}
