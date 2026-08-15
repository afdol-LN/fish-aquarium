import type { Mask } from './types'

/**
 * นับเฉพาะ pixel ที่ทึบพอ — ขอบที่ถูก antialias มีสีผสมกับความโปร่งใส
 * ค่า RGB ของมันจึงไม่ใช่สีที่เด็กเลือกจริง ๆ
 */
const OPAQUE_THRESHOLD = 128

/**
 * สีเด่นของปลา เรียงตามพื้นที่ที่ครองจากมากไปน้อย
 *
 * เด็กเลือกสีได้เฉพาะใน PALETTE เท่านั้น จึงไม่ต้อง cluster สีอะไรเลย
 * แค่จับ pixel แต่ละจุดเข้ากับสีพาเลตต์ที่ใกล้ที่สุดแล้วนับ — สีที่เพี้ยนไป
 * จากการ antialias หรือการทับกันของเส้นจะกลับเข้ากลุ่มเดิมเอง
 *
 * รับ palette เป็นพารามิเตอร์ ไม่ import จาก draw/ เพื่อให้ pipeline ไม่ผูกกับแอปวาด
 */
export function dominantColors(mask: Mask, palette: readonly string[], count = 3): string[] {
  if (palette.length === 0) return []

  const swatches = palette.map(parseHex)
  const tally = new Array<number>(palette.length).fill(0)
  const { data, width, height } = mask

  for (let i = 0; i < width * height; i++) {
    const at = i * 4
    if (data[at + 3] < OPAQUE_THRESHOLD) continue

    const r = data[at]
    const g = data[at + 1]
    const b = data[at + 2]

    let best = 0
    let bestDistance = Infinity
    for (let s = 0; s < swatches.length; s++) {
      const [sr, sg, sb] = swatches[s]
      const distance = (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        best = s
      }
    }

    tally[best]++
  }

  return palette
    .map((color, index) => ({ color, pixels: tally[index] }))
    .filter((entry) => entry.pixels > 0)
    .sort((a, b) => b.pixels - a.pixels)
    .slice(0, count)
    .map((entry) => entry.color)
}

function parseHex(color: string): [number, number, number] {
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
  ]
}
