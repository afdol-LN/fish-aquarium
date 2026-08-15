import { describe, expect, it } from 'vitest'
import { computeFloodFill, parseHexColor } from './floodFill'

/** สร้างผืน pixel เปล่า (โปร่งใสทั้งหมด) */
function blank(width: number, height: number): Uint8ClampedArray {
  return new Uint8ClampedArray(width * height * 4)
}

function setPixel(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  rgba: [number, number, number, number],
): void {
  const o = (y * width + x) * 4
  data[o] = rgba[0]
  data[o + 1] = rgba[1]
  data[o + 2] = rgba[2]
  data[o + 3] = rgba[3]
}

const INK: [number, number, number, number] = [0, 0, 0, 255]

/** วาดกรอบสี่เหลี่ยมทึบ เว้นช่องว่างได้ตามต้องการเพื่อจำลองเส้นที่ไม่ปิด */
function drawBox(
  data: Uint8ClampedArray,
  width: number,
  box: { x0: number; y0: number; x1: number; y1: number },
  gap?: { x: number; y: number },
): void {
  for (let x = box.x0; x <= box.x1; x += 1) {
    setPixel(data, width, x, box.y0, INK)
    setPixel(data, width, x, box.y1, INK)
  }
  for (let y = box.y0; y <= box.y1; y += 1) {
    setPixel(data, width, box.x0, y, INK)
    setPixel(data, width, box.x1, y, INK)
  }
  if (gap) setPixel(data, width, gap.x, gap.y, [0, 0, 0, 0])
}

describe('computeFloodFill', () => {
  it('เทสีในรูปปิดได้พื้นที่ข้างในพอดี ไม่ล้นออกนอกกรอบ', () => {
    const w = 40
    const h = 30
    const data = blank(w, h)
    drawBox(data, w, { x0: 5, y0: 5, x1: 20, y1: 18 })

    const result = computeFloodFill(data, w, h, 12, 10)

    expect(result.touchesBorder).toBe(false)
    // ข้างในกรอบคือ 14 × 12 pixel
    expect(result.count).toBe(14 * 12)
    expect(result.mask[10 * w + 12]).toBe(1)
    // นอกกรอบต้องไม่โดน
    expect(result.mask[2 * w + 2]).toBe(0)
  })

  it('เส้นไม่ปิดแม้แค่ pixel เดียว สีจะรั่วออกไปถึงขอบกระดาษ', () => {
    const w = 40
    const h = 30
    const data = blank(w, h)
    drawBox(data, w, { x0: 5, y0: 5, x1: 20, y1: 18 }, { x: 12, y: 5 })

    expect(computeFloodFill(data, w, h, 12, 10).touchesBorder).toBe(true)
  })

  it('แตะพื้นที่ว่างนอกรูป ก็ถือว่าไปถึงขอบเหมือนกัน', () => {
    const w = 40
    const h = 30
    const data = blank(w, h)
    drawBox(data, w, { x0: 5, y0: 5, x1: 20, y1: 18 })

    expect(computeFloodFill(data, w, h, 30, 25).touchesBorder).toBe(true)
  })

  it('แตะบนเส้นทึบ = เปลี่ยนสีทั้งเส้นนั้น ไม่ลามออกไปพื้นที่ว่างรอบ ๆ', () => {
    const w = 40
    const h = 30
    const data = blank(w, h)
    drawBox(data, w, { x0: 5, y0: 5, x1: 20, y1: 18 })

    const result = computeFloodFill(data, w, h, 12, 5)

    expect(result.touchesBorder).toBe(false)
    // เฉพาะ pixel บนกรอบ 16×14 = 56 จุด ไม่รวมข้างในและข้างนอก
    expect(result.count).toBe(56)
    expect(result.mask[5 * w + 12]).toBe(1)
    expect(result.mask[10 * w + 12]).toBe(0)
  })

  it('กินขอบที่ผ่าน anti-alias เข้าไปด้วย จะได้ไม่เหลือรัศมีขาวคั่น', () => {
    const w = 20
    const h = 10
    const data = blank(w, h)
    drawBox(data, w, { x0: 2, y0: 2, x1: 12, y1: 7 })
    // จำลองขอบจาง ๆ ด้านในเส้น
    setPixel(data, w, 5, 3, [0, 0, 0, 90])

    const result = computeFloodFill(data, w, h, 7, 4)
    expect(result.mask[3 * w + 5]).toBe(1)
  })

  it('เทสีทับสีเดิมได้ โดยกินเฉพาะบริเวณที่เป็นสีเดียวกัน', () => {
    const w = 20
    const h = 10
    const data = blank(w, h)
    // แถบสีส้มทึบสองแถว
    for (let x = 4; x <= 10; x += 1) {
      setPixel(data, w, x, 4, [240, 120, 60, 255])
      setPixel(data, w, x, 5, [240, 120, 60, 255])
    }

    const result = computeFloodFill(data, w, h, 6, 4)
    expect(result.touchesBorder).toBe(false)
    expect(result.count).toBe(14)
  })

  it('แตะนอกขอบเขตภาพไม่พังและไม่เทอะไร', () => {
    const data = blank(10, 10)
    expect(computeFloodFill(data, 10, 10, -1, 5).count).toBe(0)
    expect(computeFloodFill(data, 10, 10, 5, 99).count).toBe(0)
  })
})

describe('parseHexColor', () => {
  it('แปลงสีในพาเลตต์ได้ถูกต้อง', () => {
    expect(parseHexColor('#E23D28')).toEqual([0xe2, 0x3d, 0x28])
    expect(parseHexColor('#000000')).toEqual([0, 0, 0])
    expect(parseHexColor('#FFFFFF')).toEqual([255, 255, 255])
  })
})
