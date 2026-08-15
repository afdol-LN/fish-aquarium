import { describe, expect, it } from 'vitest'
import { checkNickname } from './nickname'

const accepted = (raw: string) => checkNickname(raw)
const rejected = (raw: string) => {
  const result = checkNickname(raw)
  expect(result.ok, `"${raw}" ควรถูกปฏิเสธ`).toBe(false)
  return result
}

describe('checkNickname', () => {
  it('รับชื่อธรรมดา', () => {
    for (const name of ['ปลาทอง', 'นีโม่', 'Bubbles', 'เจ้าส้ม', 'ปลาของหนู']) {
      expect(accepted(name)).toEqual({ ok: true, value: name })
    }
  })

  it('ตัดช่องว่างหัวท้ายและยุบช่องว่างซ้ำ', () => {
    expect(accepted('  ปลา   ทอง  ')).toEqual({ ok: true, value: 'ปลา ทอง' })
  })

  it('ปล่อยให้ไม่ตั้งชื่อก็ได้', () => {
    expect(accepted('')).toEqual({ ok: true, value: null })
    expect(accepted('    ')).toEqual({ ok: true, value: null })
  })

  it('ปฏิเสธชื่อที่ยาวเกินไป', () => {
    const result = rejected('ก'.repeat(25))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('สั้น')
  })

  it('รับชื่อที่ยาวพอดีขอบเขต', () => {
    expect(accepted('ก'.repeat(24)).ok).toBe(true)
  })

  it('ปฏิเสธคำหยาบภาษาไทย', () => {
    for (const name of ['ควย', 'เหี้ย', 'ปลาเย็ด', 'อีสัส']) rejected(name)
  })

  it('ปฏิเสธคำหยาบภาษาอังกฤษไม่ว่าพิมพ์เล็กพิมพ์ใหญ่', () => {
    for (const name of ['fuck', 'FUCK', 'Shit', 'my bitch']) rejected(name)
  })

  // เด็กที่ตั้งใจเลี่ยงจะเว้นวรรคหรือพิมพ์ซ้ำ ถ้าเทียบตรง ๆ จะหลุดหมด
  it('จับได้แม้แทรกช่องว่างหรือพิมพ์ตัวซ้ำ', () => {
    for (const name of ['ค ว ย', 'คววย', 'f u c k', 'fuuuck', 'ค-ว-ย']) rejected(name)
  })

  it('จับได้แม้ใช้ตัวเลขแทนตัวอักษร', () => {
    for (const name of ['sh1t', 'fu(k', 'b1tch']) rejected(name)
  })

  // ตัวกรองที่ปฏิเสธชื่อบริสุทธิ์บ่อย ๆ แย่กว่าตัวกรองที่หลุดบ้าง
  // เพราะเด็กจะยืนงงว่าทำไมชื่อที่ตั้งใจดีถึงใช้ไม่ได้
  it('ไม่เผลอปฏิเสธชื่อบริสุทธิ์ที่มีคำหยาบซ่อนอยู่ข้างใน', () => {
    for (const name of ['classic', 'Cassidy', 'หีบเพลง', 'assam', 'Grass']) {
      expect(accepted(name).ok, `"${name}" ควรผ่าน`).toBe(true)
    }
  })

  it('บอกเหตุผลที่เด็กอ่านรู้เรื่องเมื่อเจอคำหยาบ', () => {
    const result = rejected('ควย')
    if (!result.ok) expect(result.reason).toMatch(/ชื่อ/)
  })
})
