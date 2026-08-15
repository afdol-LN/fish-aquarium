import { describe, expect, it } from 'vitest'
import {
  MIN_WIDTH_RATIO,
  PRESSURE_SMOOTHING,
  clampBounds,
  drawingBounds,
  midpoint,
  smoothPressure,
  widthAt,
} from './strokeMath'
import type { Point, Stroke } from './types'

function stroke(points: Point[], overrides: Partial<Stroke> = {}): Stroke {
  return { tool: 'brush', color: '#000000', width: 10, usePressure: true, points, ...overrides }
}

describe('midpoint', () => {
  it('หาจุดกึ่งกลางของทั้งพิกัดและแรงกด', () => {
    expect(midpoint({ x: 0, y: 0, p: 0 }, { x: 10, y: 20, p: 1 })).toEqual({ x: 5, y: 10, p: 0.5 })
  })
})

describe('smoothPressure', () => {
  it('ขยับเข้าหาค่าใหม่ทีละส่วน ไม่กระโดดตาม noise', () => {
    expect(smoothPressure(0, 1)).toBeCloseTo(PRESSURE_SMOOTHING)
    expect(smoothPressure(0.5, 0.5)).toBeCloseTo(0.5)
  })

  it('ลู่เข้าหาค่าจริงเมื่อกดค้าง', () => {
    let p = 0
    for (let i = 0; i < 40; i += 1) p = smoothPressure(p, 0.8)
    expect(p).toBeCloseTo(0.8, 3)
  })

  it('หนีบค่าที่เกินช่วง 0..1 ให้อยู่ในกรอบ', () => {
    expect(smoothPressure(0, 5)).toBeCloseTo(PRESSURE_SMOOTHING)
    expect(smoothPressure(0, -5)).toBe(0)
  })
})

describe('widthAt', () => {
  it('ใช้ความหนาฐานคงที่เมื่อเส้นนั้นไม่ได้ใช้แรงกด (นิ้ว หรือยางลบ)', () => {
    const s = stroke([], { usePressure: false })
    expect(widthAt(s, { x: 0, y: 0, p: 0 })).toBe(10)
    expect(widthAt(s, { x: 0, y: 0, p: 1 })).toBe(10)
  })

  it('กดเต็มแรงได้ความหนาเต็ม กดเบาสุดได้ตามอัตราขั้นต่ำ', () => {
    const s = stroke([])
    expect(widthAt(s, { x: 0, y: 0, p: 1 })).toBeCloseTo(10)
    expect(widthAt(s, { x: 0, y: 0, p: 0 })).toBeCloseTo(10 * MIN_WIDTH_RATIO)
  })

  it('จุดแรกของเส้นใช้กฎเดียวกับที่เหลือ — กันจุดใหญ่โด่งตอนแตะปากกาลง', () => {
    const s = stroke([{ x: 0, y: 0, p: 0.1 }])
    const firstPointWidth = widthAt(s, s.points[0])
    expect(firstPointWidth).toBeLessThan(s.width)
    expect(firstPointWidth).toBeCloseTo(10 * (MIN_WIDTH_RATIO + 0.6 * 0.1))
  })
})

describe('drawingBounds', () => {
  it('คืน null เมื่อยังไม่มีอะไรถูกวาด', () => {
    expect(drawingBounds([])).toBeNull()
  })

  it('รวมครึ่งความหนาเส้นเข้าไปในกรอบด้วย', () => {
    const s = stroke([
      { x: 100, y: 100, p: 1 },
      { x: 200, y: 150, p: 1 },
    ])
    expect(drawingBounds([s])).toEqual({ x: 95, y: 95, w: 110, h: 60 })
  })

  it('ไม่นับเส้นยางลบเพราะมันลบ ไม่ได้เพิ่มพื้นที่ภาพ', () => {
    const drawn = stroke([{ x: 100, y: 100, p: 1 }])
    const erased = stroke([{ x: 900, y: 700, p: 1 }], { tool: 'eraser' })
    expect(drawingBounds([drawn, erased])).toEqual(drawingBounds([drawn]))
  })

  it('คืน null เมื่อมีแต่เส้นยางลบ', () => {
    expect(drawingBounds([stroke([{ x: 10, y: 10, p: 1 }], { tool: 'eraser' })])).toBeNull()
  })

  it('เผื่อขอบรอบด้านตามค่า padding', () => {
    const s = stroke([{ x: 100, y: 100, p: 1 }], { width: 0 })
    expect(drawingBounds([s], 12)).toEqual({ x: 88, y: 88, w: 24, h: 24 })
  })
})

describe('clampBounds', () => {
  it('ตัดส่วนที่เลยขอบกระดาษออก', () => {
    expect(clampBounds({ x: -20, y: -10, w: 100, h: 100 }, 1024, 768)).toEqual({
      x: 0,
      y: 0,
      w: 80,
      h: 90,
    })
  })

  it('ไม่ยอมให้กว้าง/สูงเป็นศูนย์ เพราะ canvas ขนาด 0 สร้างไม่ได้', () => {
    const result = clampBounds({ x: 2000, y: 2000, w: 10, h: 10 }, 1024, 768)
    expect(result.w).toBeGreaterThan(0)
    expect(result.h).toBeGreaterThan(0)
  })
})
