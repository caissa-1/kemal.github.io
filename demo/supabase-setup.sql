-- ============================================================================
-- HAIR SALOON — SUPABASE RANDEVU VERİTABANI & GÜVENLİK KURULUMU (RLS)
-- ============================================================================
-- Kurulum:
-- 1) Supabase panelinde SQL Editor -> Create a new snippet açın.
-- 2) Bu dosyanın tamamını yapıştırıp "Run" butonuna basın.
-- 3) Authentication -> Sign In / Providers -> Email içinden
--    "Allow new users to sign up" seçeneğini KAPATIN ve
--    Authentication -> Users -> Add user ile işletme sahibi hesabını oluşturun.
-- 4) En alttaki INSERT satırında kendi admin e-postanızı yazıp çalıştırarak
--    sadece o hesaba yönetim yetkisi verin.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1) YETKİLİ YÖNETİCİ LİSTESİ (RLS Allowlist — signup açılsa bile başkası erişemez)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
-- Dışarıdan (anon/authenticated) admin_users tablosuna okuma/yazma izni verilmez.

-- 2) RANDEVULAR TABLOSU
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  appointment_date date not null,
  start_hour smallint not null check (start_hour between 10 and 19),
  duration_hours smallint not null default 1 check (duration_hours between 1 and 10),
  stylist_id text not null default 'any' check (char_length(stylist_id) <= 40),
  stylist_name text not null default 'Fark etmez' check (char_length(stylist_name) <= 80),
  services_json jsonb not null default '[]'::jsonb,
  total_price text not null default '' check (char_length(total_price) <= 40),
  total_minutes smallint not null default 60 check (total_minutes between 0 and 1200),
  client_name text not null check (char_length(trim(client_name)) between 2 and 120),
  client_phone text not null check (char_length(trim(client_phone)) between 10 and 30),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'cancelled')),
  created_at timestamptz not null default now()
);

-- Bitiş saati kapanışı (20:00) aşamaz (ör. 18:00 + 10 saat = 28:00 engellenir)
alter table public.appointments drop constraint if exists appointments_end_hour_check;
alter table public.appointments
  add constraint appointments_end_hour_check check (start_hour + duration_hours <= 20);

-- Eski kurulumdan yükseltme uyumu (total_minutes üst sınırını 1200'e çıkarır)
alter table public.appointments drop constraint if exists appointments_total_minutes_check;
alter table public.appointments
  add constraint appointments_total_minutes_check check (total_minutes between 0 and 1200);

create index if not exists idx_appointments_date_status
  on public.appointments (appointment_date, status);

-- RLS KİLİDİ: Yalnızca public.admin_users içindeki yetkili yönetici tam erişebilir!
alter table public.appointments enable row level security;

drop policy if exists "Owner full access" on public.appointments;
create policy "Owner full access"
  on public.appointments
  for all
  to authenticated
  using (exists (select 1 from public.admin_users au where au.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users au where au.user_id = auth.uid()));

-- 3) TELEFON NORMALİZASYON YARDIMCISI (+90532..., 0532..., 532-000... -> 5320000000)
create or replace function public.normalize_tr_phone(p_raw text)
returns text
language plpgsql
immutable
as $$
declare
  v_digits text := regexp_replace(coalesce(p_raw, ''), '\D', '', 'g');
begin
  if length(v_digits) = 12 and left(v_digits, 2) = '90' then
    v_digits := substr(v_digits, 3);
  elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substr(v_digits, 2);
  end if;
  return right(v_digits, 10);
end;
$$;

-- 4) ZİYARETÇİ FONKSİYONU 1: Sadece onaylı gün/saat bilgisini döner (İSİM/TELEFON YOK!)
create or replace function public.get_busy_slots(p_from date, p_to date)
returns table (
  appointment_date date,
  start_hour smallint,
  duration_hours smallint,
  stylist_id text
)
language sql
security definer
set search_path = public
as $$
  select
    a.appointment_date,
    a.start_hour,
    a.duration_hours,
    a.stylist_id
  from public.appointments a
  where a.status = 'approved'
    and a.appointment_date between p_from and p_to
  order by a.appointment_date, a.start_hour;
$$;

-- 5) ZİYARETÇİ FONKSİYONU 2: Çakışma, kapalı gün, JSON boyutu ve normalize spam korumalı talep
create or replace function public.create_appointment_request(
  p_date date,
  p_start_hour smallint,
  p_duration_hours smallint,
  p_stylist_id text,
  p_stylist_name text,
  p_services jsonb,
  p_total_price text,
  p_total_minutes smallint,
  p_client_name text,
  p_client_phone text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Salon ayarlarına göre gerekirse güncelleyin:
  v_team_capacity constant int := 3;
  v_closed_dow constant int := 1; -- 1 = Pazartesi kapalı

  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_clean_name text := trim(coalesce(p_client_name, ''));
  v_clean_phone text := trim(coalesce(p_client_phone, ''));
  v_norm_phone text := public.normalize_tr_phone(p_client_phone);
  v_dur smallint := greatest(1, least(10, coalesce(p_duration_hours, 1)));
  v_stylist_id text := coalesce(nullif(trim(p_stylist_id), ''), 'any');
  v_services jsonb := coalesce(p_services, '[]'::jsonb);
  v_recent_count int;
  v_h int;
  v_has_all_block boolean;
  v_has_same_stylist boolean;
  v_slot_used int;
  v_new_id uuid;
begin
  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 120 then
    raise exception 'Geçerli bir isim soyisim girin.';
  end if;

  if length(v_norm_phone) <> 10 or left(v_norm_phone, 1) <> '5' then
    raise exception 'Lütfen 5 ile başlayan 10 haneli telefon numarası girin.';
  end if;

  if p_date < v_today or p_date > v_today + 35 then
    raise exception 'Randevu tarihi izin verilen 1 aylık aralık dışında.';
  end if;

  if extract(dow from p_date) = v_closed_dow then
    raise exception 'Seçilen gün salonumuz kapalıdır.';
  end if;

  if p_start_hour < 10 or p_start_hour > 19 or (p_start_hour + v_dur) > 20 then
    raise exception 'Randevu saatleri 10:00 – 20:00 aralığını aşamaz.';
  end if;

  if jsonb_typeof(v_services) <> 'array'
     or jsonb_array_length(v_services) > 15
     or octet_length(v_services::text) > 4096 then
    raise exception 'Geçersiz hizmet listesi.';
  end if;

  -- Normalize edilmiş telefon numarasıyla son 24 saatte en fazla 3 bekleyen talep
  select count(*) into v_recent_count
  from public.appointments
  where public.normalize_tr_phone(client_phone) = v_norm_phone
    and status = 'pending'
    and created_at > now() - interval '24 hours';

  if v_recent_count >= 3 then
    raise exception 'Aynı numara ile çok fazla bekleyen talep oluşturuldu.';
  end if;

  -- Sunucu tarafı çakışma ve kapasite kontrolü (onaylı randevulara karşı)
  for v_h in p_start_hour .. (p_start_hour + v_dur - 1) loop
    select
      coalesce(bool_or(a.stylist_id = 'all'), false),
      coalesce(bool_or(v_stylist_id <> 'any' and a.stylist_id = v_stylist_id), false),
      count(*)
    into v_has_all_block, v_has_same_stylist, v_slot_used
    from public.appointments a
    where a.status = 'approved'
      and a.appointment_date = p_date
      and v_h >= a.start_hour
      and v_h < (a.start_hour + a.duration_hours);

    if v_has_all_block or v_has_same_stylist or v_slot_used >= v_team_capacity then
      raise exception 'Seçilen tarih ve saat aralığı artık dolu. Lütfen başka bir saat seçin.';
    end if;
  end loop;

  insert into public.appointments (
    appointment_date,
    start_hour,
    duration_hours,
    stylist_id,
    stylist_name,
    services_json,
    total_price,
    total_minutes,
    client_name,
    client_phone,
    note,
    status
  ) values (
    p_date,
    p_start_hour,
    v_dur,
    v_stylist_id,
    coalesce(nullif(trim(p_stylist_name), ''), 'Fark etmez'),
    v_services,
    left(coalesce(p_total_price, ''), 40),
    greatest(0, least(1200, coalesce(p_total_minutes, 60))),
    v_clean_name,
    v_clean_phone,
    left(trim(coalesce(p_note, '')), 500),
    'pending'
  )
  returning id into v_new_id;

  return jsonb_build_object('id', v_new_id, 'status', 'pending');
end;
$$;

revoke all on function public.normalize_tr_phone(text) from public;
grant execute on function public.normalize_tr_phone(text) to anon, authenticated;

revoke all on function public.get_busy_slots(date, date) from public;
grant execute on function public.get_busy_slots(date, date) to anon, authenticated;

revoke all on function public.create_appointment_request(date, smallint, smallint, text, text, jsonb, text, smallint, text, text, text) from public;
grant execute on function public.create_appointment_request(date, smallint, smallint, text, text, jsonb, text, smallint, text, text, text) to anon, authenticated;

-- ============================================================================
-- SON ADIM — YÖNETİCİ YETKİSİ TANIMLAMA:
-- Authentication -> Users kısmında oluşturduğunuz e-postayı aşağıya yazıp
-- bu 3 satırı ayrıca çalıştırın (yorum işaretlerini "--" kaldırarak):
--
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'ADMIN_EPOSTANIZ@ornek.com'
-- on conflict do nothing;
-- ============================================================================
