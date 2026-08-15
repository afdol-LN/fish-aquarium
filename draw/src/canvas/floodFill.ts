/** alpha ต่ำกว่านี้ถือว่าเป็นพื้นที่ว่าง */
export const EMPTY_ALPHA = 16

/**
 * ขอบเส้นที่ผ่าน anti-alias มี alpha ไล่ระดับ
 * ถ้าเทสีหยุดที่ alpha > 0 จะเหลือขอบจาง ๆ คั่นระหว่างสีที่เทกับเส้น เห็นเป็นรัศมีขาว
 * จึงยอมให้สีกินเข้าไปในขอบจนถึงครึ่งทาง แล้วแกนทึบของเส้นจะยังทับอยู่ด้านบน
 */
export const ALPHA_GATE = 128

/** ความต่างของสีที่ยังถือว่าเป็นพื้นที่เดียวกัน ตอนเทสีทับสีเดิม */
export const COLOR_TOLERANCE = 48

export interface FloodFillResult {
  /** 1 = pixel นี้จะถูกเท (index เดียวกับ width × height) */
  mask: Uint8Array
  /** ไม่มีความหมายเมื่อ touchesBorder เป็น true เพราะหยุดนับกลางคัน */
  count: number
  /**
   * สีไหลไปถึงขอบกระดาษ แปลว่าไม่ได้อยู่ในรูปปิด — เส้นไม่บรรจบ หรือแตะนอกรูป
   * ทั้งสองกรณีเราไม่ต้องการผลลัพธ์ จึงหยุดทันทีที่รู้
   */
  touchesBorder: boolean
}

/**
 * Scanline flood fill บน ImageData ตรง ๆ ไม่แตะ DOM จึงเทสใน node ได้
 *
 * โจทย์จริงมีสองแบบ และเงื่อนไขการ match ต่างกัน:
 * - แตะพื้นที่ว่างข้างในรูป (ปกติ) → กินทุก pixel ที่ยังไม่ทึบ
 * - แตะทับสีที่เทไว้แล้ว (เปลี่ยนใจ) → กินเฉพาะ pixel ที่สีใกล้เคียงของเดิม
 */
export function computeFloodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
): FloodFillResult {
  const mask = new Uint8Array(width * height)
  const result: FloodFillResult = { mask, count: 0, touchesBorder: false }

  if (startX < 0 || startY < 0 || startX >= width || startY >= height) return result

  const start = startY * width + startX
  const targetR = data[start * 4]
  const targetG = data[start * 4 + 1]
  const targetB = data[start * 4 + 2]
  const fillingEmpty = data[start * 4 + 3] < EMPTY_ALPHA

  const matches = (index: number): boolean => {
    if (mask[index] === 1) return false
    const offset = index * 4
    const alpha = data[offset + 3]
    if (fillingEmpty) return alpha < ALPHA_GATE
    if (alpha < ALPHA_GATE) return false
    return (
      Math.abs(data[offset] - targetR) <= COLOR_TOLERANCE &&
      Math.abs(data[offset + 1] - targetG) <= COLOR_TOLERANCE &&
      Math.abs(data[offset + 2] - targetB) <= COLOR_TOLERANCE
    )
  }

  if (!matches(start)) return result

  // เก็บ x กับ y สลับกันใน array เดียว เลี่ยงการสร้าง object ต่อ pixel
  const stack: number[] = [startX, startY]

  while (stack.length > 0) {
    const y = stack.pop() as number
    const x = stack.pop() as number
    const rowStart = y * width
    if (!matches(rowStart + x)) continue

    let left = x
    while (left - 1 >= 0 && matches(rowStart + left - 1)) left -= 1
    let right = x
    while (right + 1 < width && matches(rowStart + right + 1)) right += 1

    if (y === 0 || y === height - 1 || left === 0 || right === width - 1) {
      // ไม่ต้องสแกนต่อให้เสียเวลา ผลลัพธ์นี้จะถูกทิ้งอยู่แล้ว
      result.touchesBorder = true
      return result
    }

    for (let i = left; i <= right; i += 1) {
      mask[rowStart + i] = 1
      result.count += 1
    }

    for (let i = left; i <= right; i += 1) {
      if (y > 0 && matches(rowStart - width + i)) stack.push(i, y - 1)
      if (y < height - 1 && matches(rowStart + width + i)) stack.push(i, y + 1)
    }
  }

  return result
}

/** แปลง '#RRGGBB' เป็นสามช่อง — พาเลตต์เป็นรูปแบบนี้ทั้งหมด */
export function parseHexColor(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}
