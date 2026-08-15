-- Sketch Aquarium v3 · P1
-- วางทั้งไฟล์นี้ลง SQL Editor ของ Supabase แล้วกด Run ครั้งเดียวจบ
-- รันซ้ำได้ไม่พัง ทุกขั้นตอนมี guard
--
-- หลักคิดเรื่องความปลอดภัย: anon key ฝังอยู่ในหน้าเว็บที่ใครเปิดลิงก์ tunnel ก็อ่านได้
-- จึงออกแบบบนสมมติฐานว่ามันหลุดแน่นอน — เขียนได้อย่างเดียว แก้และลบไม่ได้เลย

-- ── สถานะของปลา ────────────────────────────────────────────
-- ไม่มี 'processing' กับ 'pending_review' แบบสเปค v2 เพราะ v3 ไม่มีคิวประมวลผล
-- และปลาขึ้นจอทันที · 'hidden' ไว้ให้ P3 กดซ่อนย้อนหลัง
do $$
begin
  if not exists (select 1 from pg_type where typname = 'creature_status') then
    create type creature_status as enum ('active', 'hidden', 'expired');
  end if;
end $$;

-- ── ปลา ────────────────────────────────────────────────────
-- ตารางนี้ถูก query ทุกไม่กี่วินาทีจากจอ ต้องเล็กและเร็ว
-- ไฟล์ภาพอยู่ใน storage เท่านั้น ตารางเก็บแค่ path
create table if not exists public.creatures (
  id              uuid primary key default gen_random_uuid(),
  status          creature_status not null default 'active',

  -- เก็บ path ไม่ใช่ URL เต็ม เพราะ URL ผูกกับ project ref
  -- ถ้าย้าย project หรือเปลี่ยน bucket เป็น private ทีหลัง จะได้ไม่ต้องไล่แก้ทุกแถว
  sprite_path     text  not null,
  sprite_w        int   not null,
  sprite_h        int   not null,

  rig             jsonb not null,   -- ผลจาก autoRig()
  dominant_colors jsonb not null,   -- ['#ff8a5b', ...] เรียงตามพื้นที่ที่ครอง

  nickname        text,             -- ยังไม่มี UI ใน P1 · รอ P3

  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '30 days'
);

create index if not exists idx_creatures_wall
  on public.creatures (status, created_at desc);

-- ── RLS ────────────────────────────────────────────────────
alter table public.creatures enable row level security;

drop policy if exists creatures_anon_select on public.creatures;
create policy creatures_anon_select
  on public.creatures for select to anon
  using (status = 'active');

-- insert ได้ แต่กำหนดค่าตัวเองไม่ได้ทุกอย่าง:
-- ห้ามแอบใส่ status อื่น และห้ามตั้ง expires_at ยาวเกินนโยบาย
drop policy if exists creatures_anon_insert on public.creatures;
create policy creatures_anon_insert
  on public.creatures for insert to anon
  with check (
    status = 'active'
    and expires_at <= now() + interval '31 days'
    and sprite_w between 1 and 8192
    and sprite_h between 1 and 8192
  );

-- update กับ delete ไม่มี policy โดยตั้งใจ — RLS ปฏิเสธเองโดยดีฟอลต์
-- ถ้าเผลอเพิ่มทีหลัง ใครก็ตามที่มี anon key จะลบปลาของเด็กคนอื่นได้ทั้งงาน

-- ── realtime ───────────────────────────────────────────────
-- เปิดไว้ตั้งแต่ P1 เพื่อให้ P2 ต่อ subscription ได้เลย ไม่ต้อง migrate อีกรอบ
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'creatures'
  ) then
    alter publication supabase_realtime add table public.creatures;
  end if;
end $$;

-- ── storage ────────────────────────────────────────────────
-- public read · จำกัดชนิดและขนาดที่ตัว bucket เพื่อให้ข้อจำกัดอยู่ฝั่งเซิร์ฟเวอร์
-- ไม่ใช่ฝั่ง client ที่แก้ได้ด้วย devtools
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sprites', 'sprites', true, 5242880, array['image/png'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists sprites_anon_insert on storage.objects;
create policy sprites_anon_insert
  on storage.objects for insert to anon
  with check (bucket_id = 'sprites');

-- ไม่มี update/delete policy เช่นกัน แปลว่าอัปทับไฟล์ชื่อเดิมไม่ได้
-- และลบของคนอื่นไม่ได้ · bucket เป็น public อยู่แล้วจึงอ่านผ่าน public URL ได้โดยไม่ต้องมี select policy
