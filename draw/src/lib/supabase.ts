import { createClient } from '@supabase/supabase-js'
import type { CreatureRow, PublishTarget } from './publish'

const BUCKET = 'sprites'
const TABLE = 'creatures'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// พังตั้งแต่หน้าเว็บโหลด ไม่ใช่ตอนเด็กกดปล่อยลงน้ำ
// ค่าพวกนี้ถูกฝังตอน dev server เริ่ม ถ้าขาดก็ขาดตั้งแต่ต้น การรอไปฟ้องตอนกดปุ่ม
// แปลว่าจะไปรู้เอาหน้างานตอนมีเด็กยืนรออยู่ ซึ่งเป็นจังหวะที่แย่ที่สุด
if (!url || !anonKey) {
  throw new Error(
    'ไม่พบ VITE_SUPABASE_URL หรือ VITE_SUPABASE_ANON_KEY — คัดลอก draw/.env.example เป็น draw/.env.local แล้วเติมค่าจาก Supabase dashboard',
  )
}

export const supabase = createClient(url, anonKey, {
  // ไม่มีการล็อกอิน ไม่ต้องเก็บ session ไว้ใน localStorage ของ iPad ที่เด็กใช้ต่อกัน
  auth: { persistSession: false },
})

/**
 * ตัวต่อระหว่าง publishCreature กับ Supabase จริง
 * บางที่สุดเท่าที่ทำได้ เพราะเป็นส่วนเดียวที่เทสไม่ได้โดยไม่ต่อเน็ต
 */
export const supabaseTarget: PublishTarget = {
  async uploadSprite(path: string, blob: Blob): Promise<void> {
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: 'image/png',
      // ไม่มี policy ให้เขียนทับอยู่แล้ว ตั้งตรงนี้ให้ตรงกันเพื่อไม่ให้เข้าใจผิดตอนอ่านโค้ด
      upsert: false,
    })
    if (error !== null) throw new Error(error.message)
  },

  async insertCreature(row: CreatureRow): Promise<void> {
    const { error } = await supabase.from(TABLE).insert(row)
    if (error !== null) throw new Error(error.message)
  },
}
