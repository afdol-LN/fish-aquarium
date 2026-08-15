import { describe, expect, it } from 'vitest'
import { MAX_DT, defaultFlock, stepFlock, type Boid, type FlockConfig } from './boids'

const config: FlockConfig = { ...defaultFlock(1200, 800) }

const boid = (over: Partial<Boid> = {}): Boid => ({ x: 600, y: 400, vx: 60, vy: 0, ...over })
const gap = (a: Boid, b: Boid) => Math.hypot(a.x - b.x, a.y - b.y)
const heading = (b: Boid) => Math.atan2(b.vy, b.vx)
const speed = (b: Boid) => Math.hypot(b.vx, b.vy)

/** มุมระหว่างสองทิศ คิดเป็นค่าบวกเสมอ ไม่เกิน π */
function angleBetween(a: Boid, b: Boid): number {
  const diff = Math.abs(heading(a) - heading(b)) % (2 * Math.PI)
  return diff > Math.PI ? 2 * Math.PI - diff : diff
}

function run(boids: Boid[], steps: number, dt = 1 / 60): Boid[] {
  let flock = boids
  for (let i = 0; i < steps; i++) flock = stepFlock(flock, config, dt)
  return flock
}

describe('stepFlock', () => {
  it('ผลักปลาที่เบียดกันให้ห่างออกจากกัน', () => {
    const before = [boid({ x: 600, y: 400 }), boid({ x: 604, y: 400, vx: 60 })]

    const after = run(before, 60)

    expect(gap(after[0], after[1])).toBeGreaterThan(gap(before[0], before[1]))
  })

  it('ทำให้ปลาที่อยู่ใกล้กันค่อย ๆ ว่ายไปทางเดียวกัน', () => {
    // วางห่างพอที่แรงผลักจะไม่ครอบงำ แต่ยังเห็นกันเป็นฝูงเดียว
    const before = [boid({ x: 500, y: 400, vx: 60, vy: 0 }), boid({ x: 620, y: 400, vx: 0, vy: 60 })]

    const after = run(before, 240)

    expect(angleBetween(after[0], after[1])).toBeLessThan(angleBetween(before[0], before[1]))
  })

  it('ดันปลาที่หลุดออกนอกจอให้กลับเข้ามา', () => {
    const escaped = run([boid({ x: config.width + 60, y: 400, vx: 60, vy: 0 })], 30)

    expect(escaped[0].vx).toBeLessThan(0)
  })

  it('ดันกลับได้ทุกขอบ', () => {
    expect(run([boid({ x: -60, y: 400, vx: -60, vy: 0 })], 30)[0].vx).toBeGreaterThan(0)
    expect(run([boid({ x: 600, y: -60, vx: 0, vy: -60 })], 30)[0].vy).toBeGreaterThan(0)
    expect(run([boid({ x: 600, y: config.height + 60, vx: 0, vy: 60 })], 30)[0].vy).toBeLessThan(0)
  })

  it('คุมความเร็วไม่ให้เกินหรือหยุดนิ่ง', () => {
    const flock = run(
      [boid({ vx: 5000, vy: 5000 }), boid({ x: 300, y: 300, vx: 0.0001, vy: 0 })],
      120,
    )

    for (const fish of flock) {
      expect(speed(fish)).toBeLessThanOrEqual(config.maxSpeed + 1e-6)
      expect(speed(fish)).toBeGreaterThanOrEqual(config.minSpeed - 1e-6)
    }
  })

  // สลับไปแท็บอื่นนานแล้วกลับมา dt จะกระโดดเป็นหลายวินาที
  // ถ้าไม่หนีบ ปลาทั้งฝูงจะเทเลพอร์ตออกนอกจอในเฟรมเดียวแล้วไม่กลับมาอีก
  it('หนีบ dt ที่กระโดดตอนสลับแท็บกลับมา', () => {
    const start = [boid({ x: 600, y: 400, vx: 200, vy: 0 })]

    const huge = stepFlock(start, config, 5)
    const capped = stepFlock(start, config, MAX_DT)

    expect(huge[0].x).toBeCloseTo(capped[0].x, 6)
  })

  it('ไม่แก้ของเดิม คืน array ใหม่เสมอ', () => {
    const before = [boid({ x: 100, y: 100 })]
    const snapshot = { ...before[0] }

    const after = stepFlock(before, config, 1 / 60)

    expect(before[0]).toEqual(snapshot)
    expect(after).not.toBe(before)
  })

  it('ไม่พังเมื่อไม่มีปลาเลยหรือมีตัวเดียว', () => {
    expect(stepFlock([], config, 1 / 60)).toEqual([])

    const alone = run([boid()], 60)[0]
    expect(Number.isFinite(alone.x)).toBe(true)
    expect(Number.isFinite(alone.y)).toBe(true)
    expect(Number.isFinite(alone.vx)).toBe(true)
  })

  it('ไม่ดึงดูดปลาที่อยู่ไกลเกินระยะมองเห็น', () => {
    const far = [boid({ x: 60, y: 60, vx: 0, vy: 0 }), boid({ x: 1140, y: 740, vx: 0, vy: 0 })]

    const after = run(far, 1)

    // ระยะห่างเกิน neighbor แล้ว ตัวที่สองจึงไม่มีผลกับตัวแรก
    // เหลือแต่แรงจากขอบจอซึ่งดันเข้าใน ไม่ใช่ดันเข้าหากัน
    expect(after[0].vx).toBeGreaterThan(0)
    expect(after[1].vx).toBeLessThan(0)
  })

  it('ไม่มีค่า NaN หลุดออกมาแม้ปลาซ้อนทับกันสนิท', () => {
    const stacked = run([boid({ x: 600, y: 400 }), boid({ x: 600, y: 400 })], 30)

    for (const fish of stacked) {
      for (const value of [fish.x, fish.y, fish.vx, fish.vy]) {
        expect(Number.isFinite(value)).toBe(true)
      }
    }
  })
})
