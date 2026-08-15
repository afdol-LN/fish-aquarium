export interface Boid {
  x: number
  y: number
  vx: number
  vy: number
}

export interface FlockConfig {
  width: number
  height: number
  separation: number
  neighbor: number
  minSpeed: number
  maxSpeed: number
  margin: number
  turn: number
  weights: { separation: number; alignment: number; cohesion: number }
}

export const MAX_DT = 1 / 20

export function defaultFlock(width: number, height: number): FlockConfig {
  return {
    width,
    height,
    separation: 70,
    neighbor: 260,
    minSpeed: 40,
    maxSpeed: 170,
    margin: 120,
    turn: 260,
    weights: { separation: 2.2, alignment: 0.9, cohesion: 0.5 },
  }
}

/**
 * เดินฝูงไปหนึ่งเฟรม คืน array ใหม่เสมอ ไม่แก้ของเดิม
 *
 * O(n²) โดยตั้งใจ — ที่ MAX_FISH 150 ตัวคือ 22,500 คู่ต่อเฟรม ซึ่งเบากว่าการ
 * เรนเดอร์ mesh มาก การทำ spatial grid ตอนนี้คือการเพิ่มโค้ดที่ผิดพลาดได้
 * เพื่อแก้ปัญหาที่ยังไม่มี
 */
export function stepFlock(boids: Boid[], config: FlockConfig, dt: number): Boid[] {
  // dt กระโดดได้เป็นหลายวินาทีเมื่อสลับแท็บไปแล้วกลับมา เพราะ requestAnimationFrame หยุดเดิน
  // ถ้าปล่อยผ่าน ปลาทั้งฝูงจะเทเลพอร์ตออกนอกจอในเฟรมเดียวแล้วไม่กลับมาอีก
  const step = Math.min(Math.max(dt, 0), MAX_DT)
  const { separation, neighbor, weights } = config

  return boids.map((self) => {
    let pushX = 0
    let pushY = 0
    let flockVx = 0
    let flockVy = 0
    let flockX = 0
    let flockY = 0
    let seen = 0

    for (const other of boids) {
      if (other === self) continue

      const dx = self.x - other.x
      const dy = self.y - other.y
      const distance = Math.hypot(dx, dy)
      if (distance > neighbor) continue

      if (distance < separation) {
        // ปลาสองตัวที่ทับกันสนิทให้ระยะเป็นศูนย์ หารแล้วได้ NaN ทั้งฝูง
        // ดันออกตามแกนคงที่แทน ทิศไหนก็ได้ ขอแค่ไม่ใช่ค่าเสีย
        const strength = (separation - distance) / separation
        if (distance < 1e-6) pushX += strength
        else {
          pushX += (dx / distance) * strength
          pushY += (dy / distance) * strength
        }
      }

      flockVx += other.vx
      flockVy += other.vy
      flockX += other.x
      flockY += other.y
      seen++
    }

    let ax = pushX * weights.separation * config.maxSpeed
    let ay = pushY * weights.separation * config.maxSpeed

    if (seen > 0) {
      ax += (flockVx / seen - self.vx) * weights.alignment
      ay += (flockVy / seen - self.vy) * weights.alignment
      ax += (flockX / seen - self.x) * weights.cohesion
      ay += (flockY / seen - self.y) * weights.cohesion
    }

    const edge = edgeForce(self, config)
    ax += edge.x
    ay += edge.y

    let vx = self.vx + ax * step
    let vy = self.vy + ay * step

    const speed = Math.hypot(vx, vy)
    if (speed < 1e-6) {
      // หยุดสนิทแล้วไม่มีทิศให้เร่งต่อ ผลักไปทางขวาเป็นค่าเริ่มต้น
      vx = config.minSpeed
      vy = 0
    } else if (speed > config.maxSpeed) {
      vx = (vx / speed) * config.maxSpeed
      vy = (vy / speed) * config.maxSpeed
    } else if (speed < config.minSpeed) {
      vx = (vx / speed) * config.minSpeed
      vy = (vy / speed) * config.minSpeed
    }

    // ตัวกันตกสำหรับปลาที่หลุดออกไปแล้วจริง ๆ
    //
    // แรงขอบแบบนุ่มเอาไม่อยู่เมื่อปลาพุ่งตั้งฉากเข้าขอบพอดี เพราะตัวหนีบความเร็ว
    // ขั้นต่ำดึงความเร็วกลับขึ้นทุกเฟรม การชะลอจึงไม่สะสมพอจะกลับทิศ ปลาจะค้าง
    // อยู่นอกจอตลอดกาล · ตรงนี้บังคับให้หันเข้าเสมอ ซึ่งดูไม่ออกอยู่แล้วเพราะเกิดนอกจอ
    if (self.x < 0 && vx < 0) vx = -vx
    if (self.x > config.width && vx > 0) vx = -vx
    if (self.y < 0 && vy < 0) vy = -vy
    if (self.y > config.height && vy > 0) vy = -vy

    return { x: self.x + vx * step, y: self.y + vy * step, vx, vy }
  })
}

/**
 * แรงดันกลับจากขอบจอ
 *
 * ค่อย ๆ เพิ่มแรงเมื่อเข้าใกล้ขอบแทนการเด้งกลับทันที เพราะการเด้งดูเหมือนลูกบอล
 * ไม่เหมือนปลาที่เห็นกำแพงแล้วเลี้ยว · ปลาที่หลุดออกไปแล้วยังถูกดันกลับเสมอ
 */
function edgeForce(boid: Boid, config: FlockConfig): { x: number; y: number } {
  const { width, height, margin, turn } = config
  let x = 0
  let y = 0

  if (boid.x < margin) x += turn * clamp01((margin - boid.x) / margin)
  if (boid.x > width - margin) x -= turn * clamp01((boid.x - (width - margin)) / margin)
  if (boid.y < margin) y += turn * clamp01((margin - boid.y) / margin)
  if (boid.y > height - margin) y -= turn * clamp01((boid.y - (height - margin)) / margin)

  return { x, y }
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}
