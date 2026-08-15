# P1 · Supabase + auto-rig + อัปโหลดจริง

วันที่ 2026-08-15 · ต่อจาก P0 (`draw/` วาดได้ครบ ทดสอบบน iPad จริงแล้ว)

## เป้าหมาย

ปลาที่เด็กวาดบน iPad ถูกส่งขึ้น Supabase พร้อมข้อมูลที่ P2 ต้องใช้ทำให้มันว่ายได้
จบ P1 แล้วต้องเปิด dashboard ของ Supabase เห็นไฟล์ PNG กับแถวใน `creatures` ที่มี rig ถูกต้อง

**ไม่อยู่ในขอบเขต** — จอแสดงผล (P2), โหมด template, หน้า admin (P3), การให้เด็กตั้งชื่อปลา

## สิ่งที่ตัดสินไปแล้ว

| เรื่อง | คำตอบ | เหตุผล |
|---|---|---|
| จะรู้ทิศหัวปลายังไง | ถามเด็กหลังวาดเสร็จ ปุ่ม ← / → | v2 รู้จากลูกศรบนกระดาษ v3 ไม่มีกระดาษ · การเดาจากรูปทรงพลาดกับปลาหางพัดใหญ่ และเด็กแก้ไม่ได้ |
| ปลาขึ้นจอเมื่อไหร่ | ทันทีที่อัปสำเร็จ `status = 'active'` | README วาง P3 ไว้เป็น "หน้า admin ปุ่มซ่อน" คือซ่อนย้อนหลัง ถ้าให้รออนุมัติ เด็กจะยืนงงว่าปลาตัวเองหายไปไหน |
| ให้ตั้งชื่อปลาไหม | ไม่มีใน P1 · คอลัมน์ `nickname` มีใน schema รอ UI ทีหลัง | คีย์บอร์ดไทยบน iPad กินเวลาเด็กเล็กนานกว่าที่คิด และคิวจะยาว |
| คีย์ที่ใช้ | `VITE_SUPABASE_ANON_KEY` (JWT แบบเดิม) | ตั้งไว้ใน `draw/.env.local` แล้ว |

## โครงสร้าง

```
pipeline/src/          workspace ใหม่ · TS ล้วน ไม่แตะ react ไม่แตะ DOM
  rig.ts · rig.test.ts · types.ts
supabase/migrations/
  0001_init.sql        schema + RLS + bucket ก้อนเดียว รันทีเดียวจบ
draw/src/lib/
  supabase.ts          client ตัวเดียวใช้ทั้งแอป
  publish.ts           upload + insert · ไม่มี react
draw/src/components/
  SpritePreview.tsx    เพิ่มสวิตช์ทิศหัว + สถานะการส่ง
```

`pipeline/` แยกเป็น workspace ตามที่ README วางไว้ ไม่ยัดใน `draw/` เพราะ auto-rig ไม่ใช่เรื่อง
ของแอปวาด และ P2 จะ import `Rig` type ตัวเดียวกันไปใช้ตอนทำ mesh deformation

**`rig.ts` รับแค่ mask กับตัวเลข ไม่รู้จัก canvas** ส่วนที่ดึง alpha ออกจาก canvas อยู่ใน
`StrokeCanvas` ตามเดิม แบ่งแบบนี้แล้ว `rig.test.ts` รันบน node ด้วย mask ที่สร้างจากสูตรวงรีได้
ไม่ต้อง render อะไรเลย — เป็นกติกาเดียวกับที่ `canvas/` ห้าม import react อยู่แล้ว

## pipeline/rig.ts

```ts
export interface Rig {
  version: 1
  profile: 'undulate' | 'pulse' | 'drift'
  /** เรเดียน · แกนยาว ชี้จากหางไปหัว */
  angle: number
  elongation: number
  /** joints[0] คือหัวเสมอ */
  joints: [number, number][]
  amplitude: number
}

export interface Mask {
  /** RGBA เรียงแบบ ImageData · rig อ่านเฉพาะ alpha ที่ i*4+3 */
  data: Uint8ClampedArray
  width: number
  height: number
}

export function autoRig(mask: Mask, opts: { facing: 'left' | 'right'; bones?: number }): Rig
```

ขั้นตอน:

1. วนรอบเดียวเก็บ `n · Σx · Σy · Σx² · Σy² · Σxy` ของ pixel ที่ alpha > 16
   **ไม่สร้าง array ของจุด** — ภาพ export ที่ `EXPORT_SCALE = 2` มี pixel เป็นล้าน
   ถ้าสร้าง array ก่อนจะกิน RAM เป็นสิบ MB บน iPad โดยไม่ได้อะไรเพิ่ม
2. covariance 2×2 จากผลรวมข้างบน แล้วหา eigen ด้วยสูตรปิด `l = tr/2 ± √(tr²/4 − det)`
   เมทริกซ์ 2×2 สมมาตรมีสูตรตรง ๆ ไม่ต้องลง lib เชิงเส้นทั้งก้อนมาเพื่อบรรทัดเดียว
3. `elongation = √(l₁ / max(l₂, 1e-6))` · `angle = atan2(v.y, v.x)`
4. กลับทิศแกนให้ตรงกับ `facing` ที่เด็กเลือก แล้ววาง joint เท่า ๆ กันตามแกนยาว
   ตั้งแต่ปลายหัวไปปลายหาง ความยาวคือช่วง projection ของ pixel ทั้งหมดบนแกน
5. `profile` = `undulate` เมื่อ `elongation ≥ 1.4` · ต่ำกว่านั้น `pulse`
   `amplitude = clamp(0.05 × elongation, 0.04, 0.16)`

### drift คือทางออกของทุกความล้มเหลว

mask ว่าง · pixel น้อยกว่าเกณฑ์ · ได้ NaN — ทุกกรณีคืน rig แบบ `drift` ไม่มีทางที่ `autoRig`
จะ throw หรือคืน null **ห้ามบล็อกการอัปโหลดเพราะ rig ไม่สำเร็จ** ปลาที่เลื่อนเฉย ๆ
ยังดีกว่าปลาที่ไม่ขึ้นจอ — เด็กแยกไม่ออกหรอกว่าตัวไหน deform ตัวไหนไม่ deform
แต่แยกออกทันทีว่าปลาตัวเองไม่อยู่บนจอ

### dominantColors

ทำในรอบวนเดียวกับ PCA — นับ pixel ต่อสีในพาเลตต์แล้วเอา 3 อันดับแรก
เด็กใช้ได้แค่ 12 สีใน `PALETTE` เท่านั้น จึงไม่ต้อง cluster สีอะไรเลย แค่ snap สีที่ถูก
antialias ไปหาสีพาเลตต์ที่ใกล้ที่สุดด้วยระยะใน RGB

### เทสต์ (เขียนก่อน implementation)

| mask | คาดหวัง |
|---|---|
| วงรีนอน 300×100 | `angle ≈ 0` · `elongation ≈ 3` · undulate · `joints[0].x > joints.at(-1).x` เมื่อ facing ขวา |
| วงรีเดียวกัน facing ซ้าย | joint กลับด้าน · `angle` ต่างไป π |
| วงรีตั้ง 100×300 | `angle ≈ ±π/2` |
| วงกลม | `elongation ≈ 1` · pulse |
| mask ว่าง | drift · ไม่ throw |
| pixel เดียว | drift · ไม่ throw |

## Data model

ตัดจาก v2 ทิ้งเยอะ — `stations` · `scan_events` · `sheet_uid` · `quality` · `raw_uri`
เป็นของยุคสแกนกระดาษล้วน ๆ ไม่มีความหมายบน iPad · `templates` รอ P3 ·
`venues` ยังไม่มีงานหลายที่พร้อมกัน เป็นค่าคงที่ในโค้ดพอ

```sql
create type creature_status as enum ('active','hidden','expired');

create table creatures (
  id              uuid primary key default gen_random_uuid(),
  status          creature_status not null default 'active',
  sprite_path     text  not null,
  sprite_w        int   not null,
  sprite_h        int   not null,
  rig             jsonb not null,
  dominant_colors jsonb not null,
  nickname        text,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '30 days'
);

create index idx_creatures_wall on creatures (status, created_at desc);
```

เก็บ `sprite_path` ไม่ใช่ URL เต็ม เพราะ URL ผูกกับ project ref ถ้าย้าย project
หรือเปลี่ยน bucket เป็น private ทีหลังจะต้องไล่แก้ทุกแถว

เปิด realtime publication บนตารางนี้ตั้งแต่ P1 — P2 ใช้ทันทีโดยไม่ต้อง migrate อีกรอบ

## RLS

`anon key` ฝังอยู่ในหน้าเว็บที่ใครเปิดลิงก์ tunnel ก็อ่านได้ ต้องออกแบบบนสมมติฐานว่ามันหลุดแน่นอน

| policy | ผล |
|---|---|
| select | เฉพาะ `status = 'active'` |
| insert | ต้องเป็น `status = 'active'` และ `expires_at` ไม่เกิน 31 วัน |
| update · delete | **ไม่เขียน policy** RLS ปฏิเสธเองโดยดีฟอลต์ |

bucket `sprites` — public read · บังคับ `image/png` · `file_size_limit` 5 MB ที่ตัว bucket
มี insert policy อย่างเดียว ไม่มี update/delete แปลว่าอัปทับไฟล์เดิมไม่ได้ และลบของคนอื่นไม่ได้

**ความเสี่ยงที่เหลือคือ spam insert** — free tier กันไม่ได้จริงโดยไม่มี backend
สิ่งที่กันได้จริงคือปิด tunnel เมื่อเลิกใช้ ซึ่ง README เตือนไว้แล้ว
ไม่ก่อกำแพงที่กันไม่อยู่แล้วหลอกตัวเองว่าปลอดภัย

## Flow ตอนปล่อยลงน้ำ

1. เด็กวาดเสร็จ กดปล่อยลงน้ำ → `StrokeCanvas.exportPng()` คืน blob + **alpha mask**
   (เพิ่ม mask เข้า `ExportedSprite` เพื่อไม่ต้อง decode PNG กลับมาอ่าน alpha ใหม่)
2. หน้าพรีวิวแสดงภาพ + สวิตช์ **← หันหน้าไปทาง →** ดีฟอลต์ขวา
3. กดยืนยัน → `autoRig(mask, { facing })` → upload PNG → insert row
4. สถานะบนหน้าจอ: กำลังส่ง → สำเร็จ / พลาด

### error handling

- **พลาดตอนไหนก็ได้ → เก็บ blob ไว้ใน state ให้กดลองใหม่ ไม่ต้องวาดใหม่**
  เน็ตหน้างานหลุดเป็นเรื่องปกติ ถ้าภาพหายเด็กจะเสียใจ นี่คือ error path ที่สำคัญที่สุดของ P1
- อัปไฟล์ผ่านแต่ insert พัง → เหลือไฟล์กำพร้าใน storage · **ยอมรับ ไม่เขียนโค้ดตามเก็บ**
  พื้นที่ไม่ใช่ปัญหา และโค้ด rollback มีโอกาสพังเองมากกว่าที่มันช่วย
- env ไม่ได้ตั้ง → `supabase.ts` โยน error ที่อ่านรู้เรื่องตั้งแต่ตอน import ไม่ใช่ตอนกดปุ่ม

## Definition of Done

- [ ] `npm run test` ผ่าน รวมเทสต์ `rig.test.ts` ทั้งตาราง
- [ ] `npm run typecheck` ผ่าน
- [ ] วาดบน iPad จริง → กดปล่อยลงน้ำ → เห็นไฟล์ใน bucket และแถวใน `creatures`
- [ ] ปิด Wi-Fi กลางคัน → ขึ้นข้อความพลาด → เปิดใหม่ → กดลองใหม่แล้วสำเร็จ ภาพไม่หาย
- [ ] ลองเรียก update/delete ด้วย anon key แล้วถูกปฏิเสธ
- [ ] README อัปเดตตาราง Phase และมี `.env.example`

## คำถามที่ยังเปิดอยู่ (ไม่บล็อก P1)

- `expires_at` 30 วันเอามาจาก v2 ยังไม่ได้ตรวจกับงานจริงว่าเหมาะไหม
- ยังไม่มีทางลบปลาที่ไม่เหมาะสมออก จนกว่าจะถึง P3 — ระหว่างนี้ทำได้ทาง dashboard เท่านั้น
