-- Sketch Aquarium v3 · หน้าจัดการปลาในตู้
-- วางทั้งไฟล์ลง SQL Editor แล้วกด Run · รันซ้ำได้ไม่พัง
--
-- ต้องสร้างบัญชีผู้ดูแลใน Authentication → Users → Add user ก่อน
-- แล้วค่อยรันบล็อกสุดท้ายของไฟล์นี้เพื่อผูกบัญชีนั้นเข้ากับสิทธิ์
--
-- หน้าล็อกอินของแอปรับเป็น username ไม่ใช่อีเมล แต่ Supabase Auth รองรับแค่
-- อีเมลกับเบอร์โทร แอปจึงต่อ @sketch-aquarium.local ให้เองก่อนส่ง
-- ตอนสร้างบัญชีจึงต้องใส่อีเมลเป็น <username>@sketch-aquarium.local
-- เช่นอยากล็อกอินด้วย admin ก็ใส่ admin@sketch-aquarium.local

-- ── ใครแก้ได้บ้าง ───────────────────────────────────────────
-- ที่ต้องมีตารางนี้ ไม่ใช่แค่เช็คว่า "ล็อกอินแล้ว" เพราะ Supabase เปิดให้สมัครเอง
-- ได้ตามค่าเริ่มต้น ถ้าผูกสิทธิ์ไว้กับการล็อกอินเฉย ๆ ใครสมัครก็เป็นผู้ดูแลทันที
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
-- ไม่มี policy = ไม่มีใครอ่านตารางนี้ผ่าน API ได้เลย แม้แต่ผู้ดูแลเอง
-- การตรวจสิทธิ์ทำผ่านฟังก์ชันข้างล่างซึ่งรันด้วยสิทธิ์เจ้าของตารางแทน

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ── ชื่อปลา ────────────────────────────────────────────────
-- กันความยาวที่ฝั่งเซิร์ฟเวอร์ด้วย ไม่ใช่เชื่อ maxlength ของ input อย่างเดียว
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'nickname_length'
  ) then
    alter table public.creatures
      add constraint nickname_length
      check (nickname is null or char_length(nickname) between 1 and 24);
  end if;
end $$;

-- ── สิทธิ์ของผู้ดูแล ────────────────────────────────────────
-- ผู้ดูแลต้องเห็นปลาที่ซ่อนไปแล้วด้วย ไม่งั้นกดซ่อนผิดตัวแล้วเอากลับไม่ได้
drop policy if exists creatures_admin_select on public.creatures;
create policy creatures_admin_select
  on public.creatures for select to authenticated
  using (public.is_admin());

drop policy if exists creatures_admin_update on public.creatures;
create policy creatures_admin_update
  on public.creatures for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- จำกัดถึงระดับคอลัมน์ ต่อให้ผู้ดูแลเขียน query เองก็แตะ rig หรือ sprite_path ไม่ได้
-- ข้อมูลที่ pipeline คำนวณไว้จึงไม่มีทางถูกแก้ด้วยมือจนไม่ตรงกับภาพ
revoke update on public.creatures from authenticated;
grant update (nickname, status) on public.creatures to authenticated;

-- ── ผูกบัญชีผู้ดูแล ─────────────────────────────────────────
-- 1. Authentication → Users → Add user
--    Email = admin@sketch-aquarium.local · ตั้งรหัสผ่าน · ติ๊ก Auto Confirm User
-- 2. รันคำสั่งนี้ (แก้ชื่อ username ข้างหน้า @ ถ้าตั้งไว้เป็นอย่างอื่น)
--
-- insert into public.admins (user_id, note)
-- select id, 'ผู้ดูแลงาน' from auth.users where email = 'admin@sketch-aquarium.local'
-- on conflict (user_id) do nothing;
--
-- 3. Authentication → Sign In / Providers → ปิด "Allow new users to sign up"
--    ตาราง admins กันไว้อีกชั้นอยู่แล้ว แต่ปิดไปเลยดีกว่าเปิดทิ้งไว้โดยไม่มีเหตุผล
