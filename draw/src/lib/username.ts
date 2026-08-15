export type LoginId = { ok: true; email: string } | { ok: false; reason: string }

/**
 * โดเมนหลอกสำหรับบัญชีที่ล็อกอินด้วย username
 *
 * `.local` เป็นโดเมนที่ไม่มีทางวิ่งออกอินเทอร์เน็ตได้ จึงไม่มีทางเผลอส่งเมล
 * ไปหาใครจริง ๆ และเราไม่ได้ใช้เมลอยู่แล้วเพราะสร้างบัญชีแบบ Auto Confirm
 */
export const USERNAME_DOMAIN = 'sketch-aquarium.local'

const ALLOWED = /^[a-z0-9._-]+$/

/**
 * แปลงสิ่งที่คนจัดงานพิมพ์ในช่องล็อกอินให้เป็นอีเมลที่ Supabase Auth รับได้
 *
 * Supabase Auth ล็อกอินด้วยอีเมลหรือเบอร์โทรเท่านั้น ไม่มี username ให้ใช้ในตัว
 * เราจึงเก็บ username ไว้เป็นส่วนหน้าของอีเมลที่ไม่มีอยู่จริง แทนที่จะทำระบบ
 * ล็อกอินเองซึ่งแปลว่าต้องเก็บรหัสผ่านเอง — สิ่งที่ไม่ควรทำถ้าไม่จำเป็นจริง ๆ
 *
 * พิมพ์อีเมลเต็มมาก็ใช้ได้ เผื่อบัญชีถูกสร้างด้วยอีเมลจริงไว้ก่อนแล้ว
 */
export function toLoginEmail(input: string): LoginId {
  const value = input.trim().toLowerCase()

  if (value === '') return { ok: false, reason: 'ยังไม่ได้ใส่ชื่อผู้ใช้' }
  if (value.includes(' ')) return { ok: false, reason: 'ชื่อผู้ใช้มีช่องว่างไม่ได้' }

  if (value.includes('@')) {
    const [name, domain, ...rest] = value.split('@')
    if (rest.length > 0 || name === '' || domain === undefined || !domain.includes('.')) {
      return { ok: false, reason: 'รูปแบบอีเมลไม่ถูกต้อง' }
    }
    return { ok: true, email: value }
  }

  if (!ALLOWED.test(value)) {
    return { ok: false, reason: 'ชื่อผู้ใช้ใช้ได้แค่ a-z 0-9 จุด ขีดกลาง ขีดล่าง' }
  }

  return { ok: true, email: `${value}@${USERNAME_DOMAIN}` }
}
