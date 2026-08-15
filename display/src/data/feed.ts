import { createClient } from '@supabase/supabase-js'
import type { Rig } from '@sketch-aquarium/pipeline'

export interface Creature {
  id: string
  nickname: string | null
  sprite_path: string
  sprite_w: number
  sprite_h: number
  rig: Rig
}

const COLUMNS = 'id,nickname,sprite_path,sprite_w,sprite_h,rig'
const BUCKET = 'sprites'

/**
 * ทุก 10 วินาทีจอจะถามใหม่ว่าตอนนี้มีปลาตัวไหน active อยู่บ้าง
 *
 * **จำเป็น ไม่ใช่ของแถม** — realtime ของ Supabase เคารพ RLS พอผู้ดูแลกด `hidden`
 * แถวนั้นหลุดจากสายตา anon ทันที เหตุการณ์ UPDATE จึงถูกกรองทิ้งและจอไม่มีทางรู้
 * ว่าต้องเอาปลาออก ถ้าไม่มีการถามซ้ำ ปุ่มซ่อนในหน้าจัดการจะไม่มีผลกับจอเลย
 *
 * ผลพลอยได้คือมันกู้สถานะให้เองเมื่อ realtime หลุดตอน Wi-Fi สะดุด
 */
export const RECONCILE_MS = 10_000

/** เพดานที่โหลดมาแสดงตอนเปิดจอ */
export const MAX_FISH = 150

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'ไม่พบ VITE_SUPABASE_URL หรือ VITE_SUPABASE_ANON_KEY — คัดลอก .env.example ที่รากโปรเจกต์เป็น .env.local แล้วเติมค่าจาก Supabase dashboard',
  )
}

const supabase = createClient(url, anonKey, { auth: { persistSession: false } })

export function spriteUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export interface FeedHandlers {
  onAdd(creature: Creature): void
  onRemove(id: string): void
  onTrouble(message: string): void
}

/**
 * ส่งปลาเข้าจอ — ของเดิมที่มีอยู่ ตัวใหม่แบบทันที และเอาตัวที่ถูกซ่อนออก
 * คืนฟังก์ชันสำหรับหยุดทุกอย่าง
 */
export function startFeed(handlers: FeedHandlers): () => void {
  const known = new Set<string>()
  let stopped = false

  const add = (creature: Creature): void => {
    if (stopped || known.has(creature.id)) return
    known.add(creature.id)
    handlers.onAdd(creature)
  }

  const loadAll = async (): Promise<Creature[] | null> => {
    const { data, error } = await supabase
      .from('creatures')
      .select(COLUMNS)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(MAX_FISH)

    if (error !== null) {
      handlers.onTrouble(error.message)
      return null
    }
    return (data ?? []) as Creature[]
  }

  void (async () => {
    const first = await loadAll()
    if (first === null) return
    // เรียงกลับให้ตัวเก่าเข้าจอก่อน ตัวใหม่สุดจะได้เป็นตัวท้ายเหมือนลำดับที่เกิดจริง
    for (const creature of [...first].reverse()) add(creature)
  })()

  const channel = supabase
    .channel('creatures-live')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'creatures' },
      (payload) => add(payload.new as Creature),
    )
    .subscribe()

  const timer = setInterval(() => {
    void (async () => {
      const current = await loadAll()
      if (current === null) return

      const alive = new Set(current.map((creature) => creature.id))
      for (const id of known) {
        if (!alive.has(id)) {
          known.delete(id)
          handlers.onRemove(id)
        }
      }
      // ตัวที่ realtime ตกหล่นไประหว่างเน็ตสะดุด จะถูกเก็บตรงนี้
      for (const creature of [...current].reverse()) add(creature)
    })()
  }, RECONCILE_MS)

  return () => {
    stopped = true
    clearInterval(timer)
    void supabase.removeChannel(channel)
  }
}
