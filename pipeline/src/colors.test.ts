import { describe, expect, it } from 'vitest'
import { dominantColors } from './colors'
import type { Mask } from './types'

const PALETTE = ['#E23D28', '#2C6BED', '#F7C948'] as const

/** ระบายสีทีละแถบตามสัดส่วนที่ขอ แถบแรกอยู่ซ้ายสุด */
function stripes(bands: { color: string; pixels: number }[]): Mask {
  const width = bands.reduce((sum, b) => sum + b.pixels, 0)
  const data = new Uint8ClampedArray(width * 4)

  let x = 0
  for (const band of bands) {
    const [r, g, b] = hex(band.color)
    for (let i = 0; i < band.pixels; i++, x++) {
      data[x * 4] = r
      data[x * 4 + 1] = g
      data[x * 4 + 2] = b
      data[x * 4 + 3] = 255
    }
  }

  return { data, width, height: 1 }
}

function hex(color: string): [number, number, number] {
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
  ]
}

describe('dominantColors', () => {
  it('คืนสีเดียวเมื่อทั้งภาพมีสีเดียว', () => {
    const result = dominantColors(stripes([{ color: '#E23D28', pixels: 50 }]), PALETTE)

    expect(result).toEqual(['#E23D28'])
  })

  it('เรียงตามพื้นที่ที่ครองจากมากไปน้อย', () => {
    const mask = stripes([
      { color: '#2C6BED', pixels: 10 },
      { color: '#E23D28', pixels: 60 },
      { color: '#F7C948', pixels: 30 },
    ])

    expect(dominantColors(mask, PALETTE)).toEqual(['#E23D28', '#F7C948', '#2C6BED'])
  })

  it('รวมสีที่เพี้ยนจาก antialias เข้ากับสีพาเลตต์ที่ใกล้ที่สุด', () => {
    // สีที่ต่างจาก #E23D28 อยู่นิดเดียว ต้องไม่ถูกนับเป็นอีกสีหนึ่ง
    const mask = stripes([
      { color: '#E23D28', pixels: 10 },
      { color: '#E03B26', pixels: 40 },
    ])

    expect(dominantColors(mask, PALETTE)).toEqual(['#E23D28'])
  })

  it('ไม่นับ pixel โปร่งใส', () => {
    const mask = stripes([
      { color: '#E23D28', pixels: 10 },
      { color: '#2C6BED', pixels: 40 },
    ])
    for (let x = 10; x < 50; x++) mask.data[x * 4 + 3] = 0

    expect(dominantColors(mask, PALETTE)).toEqual(['#E23D28'])
  })

  it('คืน array ว่างเมื่อไม่มีอะไรวาดอยู่เลย', () => {
    expect(dominantColors({ data: new Uint8ClampedArray(40), width: 10, height: 1 }, PALETTE)).toEqual([])
  })

  it('คืนไม่เกินจำนวนที่ขอ', () => {
    const mask = stripes([
      { color: '#E23D28', pixels: 30 },
      { color: '#2C6BED', pixels: 20 },
      { color: '#F7C948', pixels: 10 },
    ])

    expect(dominantColors(mask, PALETTE, 2)).toEqual(['#E23D28', '#2C6BED'])
  })
})
