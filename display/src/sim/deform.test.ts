import { describe, expect, it } from 'vitest'
import { WAVE_PERIOD, lateralOffset, pulseScale, type DeformInput } from './deform'

const base: DeformInput = { profile: 'undulate', amplitude: 0.1, u: 0.5, time: 0, phase: 0 }
const at = (over: Partial<DeformInput>) => lateralOffset({ ...base, ...over })

/** ระยะที่ vertex จุดนี้ขยับมากที่สุดตลอดหนึ่งคาบ */
function swing(u: number, over: Partial<DeformInput> = {}): number {
  let most = 0
  for (let i = 0; i < 200; i++) {
    const value = Math.abs(at({ u, time: (i / 200) * WAVE_PERIOD, ...over }))
    if (value > most) most = value
  }
  return most
}

/** เวลาที่จุดนี้ขยับไปสุดทางบวกภายในหนึ่งคาบ */
function crestTime(u: number): number {
  let best = 0
  let peak = -Infinity
  for (let i = 0; i < 400; i++) {
    const time = (i / 400) * WAVE_PERIOD
    const value = at({ u, time })
    if (value > peak) {
      peak = value
      best = time
    }
  }
  return best
}

describe('lateralOffset', () => {
  it('หางขยับมากกว่าหัวอย่างชัดเจน', () => {
    expect(swing(1)).toBeGreaterThan(swing(0.5) * 1.5)
    expect(swing(0.5)).toBeGreaterThan(swing(0.2))
  })

  // ปลาที่หัวส่ายเท่าหางดูเหมือนเชือกไม่เหมือนปลา
  it('หัวแทบไม่ขยับเลย', () => {
    expect(swing(0)).toBeLessThan(0.001)
  })

  it('ไม่ขยับเกิน amplitude ที่ rig กำหนดไว้', () => {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      expect(swing(u)).toBeLessThanOrEqual(base.amplitude + 1e-9)
    }
  })

  it('เป็นคาบ ค่าที่เวลาห่างกันหนึ่งคาบเท่ากัน', () => {
    for (const time of [0, 0.3, 0.7]) {
      expect(at({ time })).toBeCloseTo(at({ time: time + WAVE_PERIOD }), 6)
    }
  })

  // ถ้าทั้งตัวบิดพร้อมกัน มันจะโบกเหมือนไม้กระดานแข็ง ไม่ใช่คลื่นวิ่งไปตามตัว
  it('ไม่บิดพร้อมกันทั้งตัว — มีจังหวะที่หัวกับหางอยู่คนละฝั่ง', () => {
    const opposite = Array.from({ length: 200 }, (_, i) => (i / 200) * WAVE_PERIOD).some(
      (time) => at({ u: 0.4, time }) * at({ u: 0.9, time }) < 0,
    )
    expect(opposite).toBe(true)
  })

  it('คลื่นวิ่งจากหัวไปหาง ไม่ใช่จากหางมาหัว', () => {
    const lag = (crestTime(0.9) - crestTime(0.4) + WAVE_PERIOD) % WAVE_PERIOD
    expect(lag).toBeGreaterThan(0)
    expect(lag).toBeLessThan(WAVE_PERIOD / 2)
  })

  it('ปลาแต่ละตัวบิดไม่พร้อมกันเมื่อ phase ต่างกัน', () => {
    expect(at({ u: 0.8, time: 0.2, phase: 0 })).not.toBeCloseTo(
      at({ u: 0.8, time: 0.2, phase: 1.7 }),
      3,
    )
  })

  it('ไม่บิดด้านข้างเลยเมื่อเป็น pulse หรือ drift', () => {
    for (const profile of ['pulse', 'drift'] as const) {
      for (const u of [0.2, 0.6, 1]) {
        expect(swing(u, { profile })).toBe(0)
      }
    }
  })
})

describe('pulseScale', () => {
  const pulse = (over: Partial<DeformInput>) =>
    pulseScale({ ...base, profile: 'pulse', ...over })

  it('ขยายและหดสลับกันรอบขนาดปกติ', () => {
    const values = Array.from({ length: 200 }, (_, i) => pulse({ time: i / 100 }))
    expect(Math.max(...values)).toBeGreaterThan(1)
    expect(Math.min(...values)).toBeLessThan(1)
  })

  it('ไม่ขยายหรือหดเกิน amplitude', () => {
    for (let i = 0; i < 200; i++) {
      const value = pulse({ time: i / 100 })
      expect(value).toBeLessThanOrEqual(1 + base.amplitude + 1e-9)
      expect(value).toBeGreaterThanOrEqual(1 - base.amplitude - 1e-9)
    }
  })

  it('ไม่ขึ้นกับตำแหน่งบนตัวปลา เพราะขยายทั้งตัวพร้อมกัน', () => {
    expect(pulse({ u: 0, time: 0.3 })).toBeCloseTo(pulse({ u: 1, time: 0.3 }), 9)
  })

  it('คงขนาดเดิมเสมอเมื่อเป็น undulate หรือ drift', () => {
    for (const profile of ['undulate', 'drift'] as const) {
      for (const time of [0, 0.4, 1.3]) {
        expect(pulseScale({ ...base, profile, time })).toBe(1)
      }
    }
  })
})
