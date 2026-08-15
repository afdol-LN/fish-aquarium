import { describe, expect, it } from 'vitest'
import { ENTRANCE_SECONDS, exitPath, pointAt, spawnPath, type Bounds } from './entrance'

const bounds: Bounds = { width: 1200, height: 800 }

/** สุ่มแบบคาดเดาได้ เพื่อให้เทสต์ไม่กะพริบ */
const fixed = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

const outside = (p: { x: number; y: number }) =>
  p.x < 0 || p.y < 0 || p.x > bounds.width || p.y > bounds.height

describe('spawnPath', () => {
  it('เริ่มจากนอกจอเสมอ ไม่ว่าสุ่มได้ค่าอะไร', () => {
    for (let i = 0; i <= 20; i++) {
      const path = spawnPath(bounds, fixed(i / 20, 0.3, 0.5, 0.5))
      expect(outside(path.from), `สุ่มรอบที่ ${i}`).toBe(true)
    }
  })

  // โผล่ชิดขอบแล้วเด็กจะมองไม่ทัน ต้องว่ายเข้ามาให้เห็นชัด ๆ กลางจอ
  it('ว่ายเข้าไปหยุดแถวกลางจอ ไม่ใช่ชิดขอบ', () => {
    for (let i = 0; i <= 20; i++) {
      const { to } = spawnPath(bounds, fixed(i / 20, 0.2, 0.8, 0.4))
      expect(to.x).toBeGreaterThan(bounds.width * 0.15)
      expect(to.x).toBeLessThan(bounds.width * 0.85)
      expect(to.y).toBeGreaterThan(bounds.height * 0.15)
      expect(to.y).toBeLessThan(bounds.height * 0.85)
    }
  })

  it('เข้าได้จากทุกด้านของจอ', () => {
    const sides = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const { from } = spawnPath(bounds, fixed(i / 40, 0.5, 0.5, 0.5))
      if (from.x < 0) sides.add('ซ้าย')
      if (from.x > bounds.width) sides.add('ขวา')
      if (from.y < 0) sides.add('บน')
      if (from.y > bounds.height) sides.add('ล่าง')
    }
    expect(sides.size).toBeGreaterThanOrEqual(3)
  })
})

describe('pointAt', () => {
  // เรียกในแต่ละเทสต์ ไม่ใช่ระดับโมดูล ไม่งั้นถ้า spawnPath พังทั้งไฟล์จะ collect ไม่ผ่าน
  // แล้วจะไม่เห็นว่าเทสต์ไหนล้มด้วยเหตุอะไร
  const makePath = () => spawnPath(bounds, fixed(0.1, 0.5, 0.5, 0.5))

  it('เริ่มที่จุดออกตัวและจบที่จุดหมายพอดี', () => {
    const path = makePath()
    expect(pointAt(path, 0)).toMatchObject({ x: path.from.x, y: path.from.y })

    const end = pointAt(path, ENTRANCE_SECONDS)
    expect(end.x).toBeCloseTo(path.to.x, 6)
    expect(end.y).toBeCloseTo(path.to.y, 6)
  })

  it('ไม่เลยจุดหมายไปแม้เวลาผ่านไปนานกว่าที่กำหนด', () => {
    const path = makePath()
    const late = pointAt(path, ENTRANCE_SECONDS * 3)
    expect(late.x).toBeCloseTo(path.to.x, 6)
    expect(late.y).toBeCloseTo(path.to.y, 6)
  })

  // ต้องพุ่งเข้ามาเร็วให้สะดุดตา แล้วค่อยผ่อนลงจนนิ่งพอดีกับตอนเข้าฝูง
  // ถ้าความเร็วคงที่แล้วตัดเข้าฝูงทันที ปลาจะกระตุกให้เห็น
  it('เข้ามาเร็วแล้วค่อย ๆ ผ่อนลงตอนจบ', () => {
    const path = makePath()
    const early = pointAt(path, ENTRANCE_SECONDS * 0.1)
    const late = pointAt(path, ENTRANCE_SECONDS * 0.9)

    expect(Math.hypot(early.vx, early.vy)).toBeGreaterThan(Math.hypot(late.vx, late.vy))
  })

  it('หันหน้าไปทางที่ว่ายอยู่', () => {
    const path = makePath()
    const mid = pointAt(path, ENTRANCE_SECONDS * 0.5)
    const toward = Math.atan2(path.to.y - path.from.y, path.to.x - path.from.x)

    expect(Math.atan2(mid.vy, mid.vx)).toBeCloseTo(toward, 3)
  })
})

describe('exitPath', () => {
  it('ออกทางขอบที่ใกล้ที่สุด', () => {
    expect(exitPath({ x: 100, y: 400 }, bounds).to.x).toBeLessThan(0)
    expect(exitPath({ x: 1100, y: 400 }, bounds).to.x).toBeGreaterThan(bounds.width)
    expect(exitPath({ x: 600, y: 60 }, bounds).to.y).toBeLessThan(0)
    expect(exitPath({ x: 600, y: 740 }, bounds).to.y).toBeGreaterThan(bounds.height)
  })

  it('ออกไปพ้นจอจริง ๆ ไม่ใช่แค่แตะขอบ', () => {
    const path = exitPath({ x: 1100, y: 400 }, bounds)
    expect(pointAt(path, ENTRANCE_SECONDS)).toMatchObject({ x: path.to.x })
    expect(outside(path.to)).toBe(true)
  })

  it('เริ่มจากตำแหน่งที่ปลาอยู่ตอนนั้น ไม่กระโดด', () => {
    const path = exitPath({ x: 337, y: 211 }, bounds)
    expect(path.from).toEqual({ x: 337, y: 211 })
  })
})
