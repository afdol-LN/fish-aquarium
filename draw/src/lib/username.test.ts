import { describe, expect, it } from 'vitest'
import { USERNAME_DOMAIN, toLoginEmail } from './username'

describe('toLoginEmail', () => {
  it('ต่อโดเมนหลอกให้ username ธรรมดา', () => {
    expect(toLoginEmail('admin')).toEqual({ ok: true, email: `admin@${USERNAME_DOMAIN}` })
  })

  it('ตัดช่องว่างหัวท้ายและแปลงเป็นตัวพิมพ์เล็ก', () => {
    expect(toLoginEmail('  ADMIN  ')).toEqual({ ok: true, email: `admin@${USERNAME_DOMAIN}` })
  })

  it('รับ username ที่มีจุด ขีดกลาง ขีดล่าง', () => {
    for (const name of ['staff.01', 'kru-a', 'admin_2']) {
      expect(toLoginEmail(name).ok, name).toBe(true)
    }
  })

  // เผื่อบัญชีถูกสร้างด้วยอีเมลจริงไว้ก่อนแล้ว จะได้ไม่ต้องสร้างใหม่
  it('ปล่อยอีเมลเต็มผ่านไปตามเดิม', () => {
    expect(toLoginEmail('me@gmail.com')).toEqual({ ok: true, email: 'me@gmail.com' })
  })

  it('ปฏิเสธช่องว่าง', () => {
    expect(toLoginEmail('')).toMatchObject({ ok: false })
    expect(toLoginEmail('   ')).toMatchObject({ ok: false })
  })

  it('ปฏิเสธ username ที่มีช่องว่างข้างใน', () => {
    expect(toLoginEmail('ad min')).toMatchObject({ ok: false })
  })

  it('ปฏิเสธอักขระที่ใช้ในอีเมลไม่ได้', () => {
    for (const name of ['ad#min', 'ผู้ดูแล', 'ad/min']) {
      expect(toLoginEmail(name).ok, name).toBe(false)
    }
  })

  it('ปฏิเสธอีเมลที่รูปแบบพัง', () => {
    for (const bad of ['@gmail.com', 'me@', 'me@@gmail.com', 'me@localhost']) {
      expect(toLoginEmail(bad).ok, bad).toBe(false)
    }
  })

  it('บอกเหตุผลที่อ่านรู้เรื่องเสมอเมื่อไม่ผ่าน', () => {
    const result = toLoginEmail('ad min')
    if (!result.ok) expect(result.reason.length).toBeGreaterThan(0)
  })
})
