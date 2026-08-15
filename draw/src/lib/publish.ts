import { autoRig, dominantColors, type Mask, type Rig } from '@sketch-aquarium/pipeline'

export interface CreatureRow {
  sprite_path: string
  sprite_w: number
  sprite_h: number
  rig: Rig
  dominant_colors: string[]
  nickname: string | null
}

/**
 * สิ่งที่ publishCreature ต้องใช้จากโลกภายนอก — แค่สองอย่างนี้
 *
 * ไม่รับ SupabaseClient ตรง ๆ เพื่อให้ logic การปล่อยปลาเทสได้โดยไม่ต้องต่อเน็ต
 * ตัวต่อกับ Supabase จริงอยู่ใน supabase.ts ซึ่งบางจนไม่มีอะไรให้พัง
 */
export interface PublishTarget {
  uploadSprite(path: string, blob: Blob): Promise<void>
  insertCreature(row: CreatureRow): Promise<void>
}

export interface PublishableSprite {
  blob: Blob
  width: number
  height: number
  mask: Mask
}

export interface PublishOptions {
  /** ทิศที่เด็กบอกว่าปลาหันหน้าไป */
  facing: 'left' | 'right'
  palette: readonly string[]
  /** ชื่อที่ผ่าน checkNickname มาแล้ว — ไม่ตั้งก็ได้ */
  nickname?: string | null
}

export type PublishResult = { ok: true; path: string } | { ok: false; message: string }

/**
 * ปล่อยปลาลงน้ำ — คำนวณ rig แล้วอัปภาพ แล้วบันทึกแถว
 *
 * **ไม่ throw ไม่ว่าจะพังตรงไหน** เน็ตหน้างานหลุดเป็นเรื่องปกติ ถ้าฟังก์ชันนี้โยน
 * exception ออกมา หน้าจอจะค้างและภาพของเด็กหายไปพร้อมกัน ผู้เรียกจึงได้ผลลัพธ์
 * ที่บอกได้เสมอว่าสำเร็จหรือไม่ แล้วเก็บ blob ไว้ให้กดลองใหม่
 *
 * อัปไฟล์ก่อนบันทึกแถวเสมอ ถ้าสลับลำดับจะมีแถวที่ชี้ไปยังไฟล์ที่ยังไม่มี
 * แล้วจอจะพยายามโหลดภาพที่ไม่มีอยู่จริง
 */
export async function publishCreature(
  target: PublishTarget,
  sprite: PublishableSprite,
  options: PublishOptions,
): Promise<PublishResult> {
  const path = spriteName()

  try {
    const row: CreatureRow = {
      sprite_path: path,
      sprite_w: sprite.width,
      sprite_h: sprite.height,
      rig: autoRig(sprite.mask, { facing: options.facing }),
      dominant_colors: dominantColors(sprite.mask, options.palette),
      nickname: options.nickname ?? null,
    }

    await target.uploadSprite(path, sprite.blob)
    await target.insertCreature(row)

    return { ok: true, path }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * ชื่อไฟล์ที่ไม่ซ้ำ โดยไม่พึ่ง crypto.randomUUID
 *
 * ทางเข้าหลักตาม README คือ http://<ip>:5173 ในวง LAN ซึ่งไม่ใช่ secure context
 * Safari จึงไม่มี crypto.randomUUID ให้เรียก — ถ้าใช้มันจะพังเฉพาะตอนอยู่หน้างาน
 * แต่ผ่านตอนเทสบนเครื่อง dev ซึ่งเป็นความพังแบบที่แย่ที่สุด
 */
function spriteName(): string {
  const stamp = Date.now().toString(36)
  const suffix = Math.random().toString(36).slice(2, 10)
  return `${stamp}-${suffix}.png`
}
