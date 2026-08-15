import { describe, expect, it } from 'vitest'
import { autoRig } from './rig'
import type { Mask } from './types'

/**
 * สร้าง mask ของวงรีทึบกลางภาพ
 *
 * ใช้วงรีเพราะรู้คำตอบล่วงหน้า: วงรีทึบที่มีครึ่งแกน a กับ b มีความแปรปรวนตามแกน
 * เท่ากับ a²/4 และ b²/4 ค่า elongation ที่ถูกต้องจึงเท่ากับ a/b พอดี
 * ถ้าคำนวณ PCA ผิดสูตร ตัวเลขจะเพี้ยนทันทีแบบที่รูปทรงมั่ว ๆ จับไม่ได้
 */
function ellipseMask(width: number, height: number, rx: number, ry: number): Mask {
  const data = new Uint8ClampedArray(width * height * 4)
  const cx = width / 2
  const cy = height / 2

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      if (dx * dx + dy * dy <= 1) data[(y * width + x) * 4 + 3] = 255
    }
  }

  return { data, width, height }
}

function emptyMask(width: number, height: number): Mask {
  return { data: new Uint8ClampedArray(width * height * 4), width, height }
}

const head = (rig: { joints: [number, number][] }) => rig.joints[0]
const tail = (rig: { joints: [number, number][] }) => rig.joints[rig.joints.length - 1]

describe('autoRig', () => {
  it('หาแกนยาวของวงรีแนวนอนได้', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'right' })

    expect(Math.cos(rig.angle)).toBeCloseTo(1, 2)
    expect(rig.elongation).toBeCloseTo(3, 1)
  })

  it('หาแกนยาวของวงรีแนวตั้งได้', () => {
    const rig = autoRig(ellipseMask(200, 400, 50, 150), { facing: 'right' })

    expect(Math.abs(Math.sin(rig.angle))).toBeCloseTo(1, 2)
    expect(rig.elongation).toBeCloseTo(3, 1)
  })

  it('วางหัวไว้ทางขวาเมื่อเด็กบอกว่าปลาหันขวา', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'right' })

    expect(head(rig)[0]).toBeGreaterThan(tail(rig)[0])
  })

  it('วางหัวไว้ทางซ้ายเมื่อเด็กบอกว่าปลาหันซ้าย', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'left' })

    expect(head(rig)[0]).toBeLessThan(tail(rig)[0])
  })

  it('ให้ profile undulate กับรูปทรงยาว', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'right' })

    expect(rig.profile).toBe('undulate')
  })

  it('ให้ profile pulse กับรูปทรงกลม', () => {
    const rig = autoRig(ellipseMask(300, 300, 100, 100), { facing: 'right' })

    expect(rig.elongation).toBeCloseTo(1, 1)
    expect(rig.profile).toBe('pulse')
  })

  it('วาง joint ตามจำนวน bone ที่ขอ ครอบคลุมความยาวตัว', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'right', bones: 5 })

    expect(rig.joints).toHaveLength(6)
    // ต้องครอบคลุมความยาวจริงของวงรี ไม่ใช่แค่ครึ่งเดียว
    // วงรีกว้าง 300 pixel มีระยะจากศูนย์กลาง pixel นอกสุดข้างหนึ่งไปอีกข้างเท่ากับ 299
    expect(head(rig)[0] - tail(rig)[0]).toBeCloseTo(299, 0)
  })

  it('วาง joint ห่างเท่า ๆ กัน', () => {
    const rig = autoRig(ellipseMask(400, 200, 150, 50), { facing: 'right', bones: 4 })

    const gaps = rig.joints.slice(1).map((j, i) => Math.hypot(j[0] - rig.joints[i][0], j[1] - rig.joints[i][1]))
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0], 5)
  })

  it('จำกัด amplitude ไม่ให้เกินขอบเขตแม้รูปทรงยาวมาก', () => {
    const rig = autoRig(ellipseMask(800, 100, 390, 10), { facing: 'right' })

    expect(rig.amplitude).toBeLessThanOrEqual(0.16)
    expect(rig.amplitude).toBeGreaterThanOrEqual(0.04)
  })

  // ทุกความล้มเหลวต้องตกไป drift ห้าม throw — ปลาที่เลื่อนเฉย ๆ ยังดีกว่าปลาที่ไม่ขึ้นจอ
  it('ตกไป drift เมื่อไม่มีอะไรวาดอยู่เลย', () => {
    const rig = autoRig(emptyMask(400, 200), { facing: 'right' })

    expect(rig.profile).toBe('drift')
    expect(Number.isFinite(rig.angle)).toBe(true)
    expect(Number.isFinite(rig.elongation)).toBe(true)
  })

  it('ตกไป drift เมื่อมี pixel น้อยเกินกว่าจะหาแกนได้', () => {
    const mask = emptyMask(400, 200)
    mask.data[3] = 255

    expect(autoRig(mask, { facing: 'right' }).profile).toBe('drift')
  })

  it('คืน joints ที่ใช้ได้จริงแม้ตกไป drift', () => {
    const rig = autoRig(emptyMask(400, 200), { facing: 'right' })

    expect(rig.joints.length).toBeGreaterThan(1)
    for (const [x, y] of rig.joints) {
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
    }
  })

  it('ไม่นับ pixel ที่จาง ๆ จากขอบ antialias เป็นตัวปลา', () => {
    const mask = ellipseMask(400, 200, 150, 50)
    // แต้มรอยจางไว้มุมซ้ายบนไกล ๆ ถ้านับเป็นตัวปลาด้วย แกนจะเอียงผิดทันที
    for (let i = 0; i < 200; i++) mask.data[i * 4 + 3] = 8

    expect(Math.cos(autoRig(mask, { facing: 'right' }).angle)).toBeCloseTo(1, 2)
  })
})
