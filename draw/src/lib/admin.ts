import { supabase } from './supabase'
import { toLoginEmail } from './username'

export interface AdminCreature {
  id: string
  nickname: string | null
  status: 'active' | 'hidden' | 'expired'
  sprite_path: string
  sprite_w: number
  sprite_h: number
  created_at: string
}

export type AdminResult<T> = { ok: true; value: T } | { ok: false; message: string }

/**
 * ฟังก์ชันในไฟล์นี้ไม่ throw เหมือน publish.ts — หน้าจัดการถูกใช้ระหว่างงาน
 * ถ้ามันค้างเพราะ exception คนคุมงานจะซ่อนปลาที่ต้องซ่อนไม่ได้ในจังหวะที่ต้องการที่สุด
 */
async function attempt<T>(run: () => Promise<T>): Promise<AdminResult<T>> {
  try {
    return { ok: true, value: await run() }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

export function signIn(username: string, password: string): Promise<AdminResult<void>> {
  return attempt(async () => {
    const id = toLoginEmail(username)
    if (!id.ok) throw new Error(id.reason)

    const { error } = await supabase.auth.signInWithPassword({ email: id.email, password })
    if (error === null) return

    // ข้อความจาก Supabase เป็นภาษาอังกฤษล้วน ตัวที่เจอบ่อยที่สุดแปลไว้ให้อ่านออก
    // ระหว่างงานจริงคนจัดงานไม่มีเวลามานั่งเดาว่า "Invalid login credentials" แปลว่าอะไร
    throw new Error(
      error.message === 'Invalid login credentials'
        ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
        : error.message,
    )
  })
}

/**
 * แท็บนี้ถือ session อยู่ไหม — อ่านจากหน่วยความจำ ไม่แตะเน็ต
 *
 * ใช้กันไม่ให้ยิงถามเซิร์ฟเวอร์ตอนเปิดหน้าจัดการ เพราะ persistSession: false
 * แปลว่าเปิดหน้ามาใหม่ยังไงก็ไม่มี session การถามจึงได้คำตอบที่รู้อยู่แล้ว
 * แลกกับการรอเน็ต ซึ่งหน้างานอาจอืดหรือหลุดไปเลย
 */
export async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  return data.session !== null
}

export function signOut(): Promise<AdminResult<void>> {
  return attempt(async () => {
    await supabase.auth.signOut()
  })
}

/**
 * ล็อกอินสำเร็จไม่ได้แปลว่าเป็นผู้ดูแล — ต้องมีชื่ออยู่ในตาราง admins ด้วย
 * ถามฝั่งเซิร์ฟเวอร์ตรง ๆ แทนที่จะเดาจากการที่ query คืนแถวมาหรือไม่
 * เพราะ "ไม่มีแถว" อาจแปลว่ายังไม่มีปลาสักตัวก็ได้
 */
export function checkIsAdmin(): Promise<AdminResult<boolean>> {
  return attempt(async () => {
    const { data, error } = await supabase.rpc('is_admin')
    if (error !== null) throw new Error(error.message)
    return data === true
  })
}

export function listCreatures(): Promise<AdminResult<AdminCreature[]>> {
  return attempt(async () => {
    const { data, error } = await supabase
      .from('creatures')
      .select('id,nickname,status,sprite_path,sprite_w,sprite_h,created_at')
      .order('created_at', { ascending: false })
    if (error !== null) throw new Error(error.message)
    return (data ?? []) as AdminCreature[]
  })
}

export function setStatus(id: string, status: 'active' | 'hidden'): Promise<AdminResult<void>> {
  return attempt(async () => {
    const { error } = await supabase.from('creatures').update({ status }).eq('id', id)
    if (error !== null) throw new Error(error.message)
  })
}

export function setNickname(id: string, nickname: string | null): Promise<AdminResult<void>> {
  return attempt(async () => {
    const { error } = await supabase.from('creatures').update({ nickname }).eq('id', id)
    if (error !== null) throw new Error(error.message)
  })
}

export function spriteUrl(path: string): string {
  return supabase.storage.from('sprites').getPublicUrl(path).data.publicUrl
}
