-- ============================================================================
-- RandevuPro v2 — Güvenli & Çifte Randevu Korumalı Ücretsiz Supabase Şeması
-- (Cal.com + Easy!Appointments + Supabase RLS Best Practices)
--
-- Kurulum:
-- 1. supabase.com -> Yeni ücretsiz proje -> SQL Editor
-- 2. Bu dosyanın tamamını yapıştır ve RUN de.
-- 3. Ardından supabase-v3.0.1.sql dosyasını da çalıştır; rastgele üretilen yönetici PIN'i orada görünür.
-- ============================================================================

create extension if not exists btree_gist;

-- 1. Sistem Ayarları (Yalnızca sunucu tarafı RPC'ler okuyabilir)
create table if not exists public.app_secrets (
  key text primary key,
  value text not null
);

insert into public.app_secrets (key, value)
values ('admin_pin', substr(translate(gen_random_uuid()::text || gen_random_uuid()::text, '-abcdef', ''), 1, 8))
on conflict (key) do nothing;

-- 2. İşletmeler Tablosu (PIN sütunu dışarıya doğrudan açılmaz)
create table if not exists public.businesses (
  id text primary key,
  slug text unique not null,
  pin text not null default '1234',
  active boolean not null default true,
  data jsonb not null,
  created_at timestamptz default now()
);

-- 3. Randevular Tablosu + Postgres Seviyesinde Çifte Randevu (Double-Booking) Engeli
create table if not exists public.appointments (
  id text primary key,
  booking_code text not null,
  business_id text not null references public.businesses(id) on delete cascade,
  staff text not null default 'Fark Etmez',
  date text not null,
  time text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending',
  data jsonb not null,
  created_at timestamptz default now(),
  constraint ends_after_starts check (ends_at > starts_at),
  -- Aynı işletmede aynı usta için iptal edilmemiş iki randevu asla çakışamaz (Error 23P01)
  constraint prevent_double_booking
    exclude using gist (
      business_id with =,
      staff with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    )
    where (status <> 'cancelled' and staff <> 'Fark Etmez')
);

create index if not exists idx_appointments_biz_date on public.appointments (business_id, date);

-- 4. SIKI RLS (Row Level Security): Doğrudan tablo okuma/yazma KAPALI!
-- Müşteri telefonları, adları ve araç plakaları internetten asla çekilemez (KVKK koruması).
alter table public.app_secrets enable row level security;
alter table public.businesses enable row level security;
alter table public.appointments enable row level security;

-- Eski gevşek politikaları temizle
drop policy if exists "public_all_businesses" on public.businesses;
drop policy if exists "public_all_appointments" on public.appointments;

-- ============================================================================
-- 5. GÜVENLİ RPC FONKSİYONLARI (SECURITY DEFINER)
-- ============================================================================

-- A) Herkese açık işletme listesi (PIN alanı maskelenerek çıkar!)
create or replace function public.get_public_businesses()
returns setof jsonb
language sql
security definer
set search_path = public
as $$
  select (b.data - 'pin') || jsonb_build_object('active', b.active)
  from public.businesses b
  order by b.created_at asc;
$$;

-- B) Yalnızca dolu saat aralıklarını döndür (KİŞİSEL VERİ YOK!)
create or replace function public.get_busy_slots(p_business_id text, p_date text)
returns table(start_time text, duration int, staff text)
language sql
security definer
set search_path = public
as $$
  select
    a.time as start_time,
    coalesce((a.data->>'totalDuration')::int, 30) as duration,
    a.staff
  from public.appointments a
  where a.business_id = p_business_id
    and a.date = p_date
    and a.status <> 'cancelled';
$$;

-- C) Müşteri randevu oluşturma (Double-booking korumalı)
create or replace function public.create_booking(
  p_id text,
  p_booking_code text,
  p_business_id text,
  p_staff text,
  p_date text,
  p_time text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active boolean;
begin
  select active into v_active from public.businesses where id = p_business_id;
  if v_active is distinct from true then
    raise exception 'Bu işletme şu anda randevu kabul etmiyor.';
  end if;

  insert into public.appointments (id, booking_code, business_id, staff, date, time, starts_at, ends_at, status, data)
  values (p_id, p_booking_code, p_business_id, coalesce(p_staff, 'Fark Etmez'), p_date, p_time, p_starts_at, p_ends_at, coalesce(p_data->>'status', 'pending'), p_data);

  return p_data;
end;
$$;

-- D) Esnaf Paneli: PIN doğrulayarak kendi işletmesinin randevularını okur
create or replace function public.panel_get_appointments(p_business_id text, p_pin text)
returns setof jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz_pin text;
  v_admin_pin text;
begin
  select pin into v_biz_pin from public.businesses where id = p_business_id;
  select value into v_admin_pin from public.app_secrets where key = 'admin_pin';
  if v_biz_pin is null or (p_pin <> v_biz_pin and p_pin <> v_admin_pin) then
    raise exception 'Hatalı PIN kodu';
  end if;

  return query
    select a.data
    from public.appointments a
    where a.business_id = p_business_id
    order by a.date asc, a.time asc;
end;
$$;

-- E) Esnaf Paneli: PIN doğrulayarak randevu durumu günceller
create or replace function public.panel_update_status(p_business_id text, p_pin text, p_appointment_id text, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz_pin text;
  v_admin_pin text;
  v_updated jsonb;
begin
  select pin into v_biz_pin from public.businesses where id = p_business_id;
  select value into v_admin_pin from public.app_secrets where key = 'admin_pin';
  if v_biz_pin is null or (p_pin <> v_biz_pin and p_pin <> v_admin_pin) then
    raise exception 'Hatalı PIN kodu';
  end if;

  update public.appointments
  set status = p_status,
      data = jsonb_set(data, '{status}', to_jsonb(p_status))
  where id = p_appointment_id and business_id = p_business_id
  returning data into v_updated;

  return v_updated;
end;
$$;

-- E2) Esnaf Paneli: PIN doğrulayarak randevunun tarih, saat ve personelini günceller (Çifte randevu korumalı)
create or replace function public.panel_reschedule_appointment(
  p_business_id text,
  p_pin text,
  p_appointment_id text,
  p_date text,
  p_time text,
  p_staff text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz_pin text;
  v_admin_pin text;
  v_updated jsonb;
begin
  select pin into v_biz_pin from public.businesses where id = p_business_id;
  select value into v_admin_pin from public.app_secrets where key = 'admin_pin';
  if v_biz_pin is null or (p_pin <> v_biz_pin and p_pin <> v_admin_pin) then
    raise exception 'Hatalı PIN kodu';
  end if;

  update public.appointments
  set date = p_date,
      time = p_time,
      staff = coalesce(p_staff, staff),
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      data = p_data
  where id = p_appointment_id and business_id = p_business_id
  returning data into v_updated;

  return v_updated;
end;
$$;

-- F) Admin / Esnaf: PIN doğrulayarak işletme ekleme veya güncelleme
create or replace function public.upsert_business_secure(p_pin text, p_business jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := p_business->>'id';
  v_existing_pin text;
  v_admin_pin text;
begin
  select value into v_admin_pin from public.app_secrets where key = 'admin_pin';
  select pin into v_existing_pin from public.businesses where id = v_id;

  if v_existing_pin is null then
    -- Yeni işletme: yalnızca Süper Admin açabilir
    if p_pin <> v_admin_pin then
      raise exception 'Yeni işletme açmak için yönetici PIN gerekir';
    end if;
  else
    -- Mevcut işletme: kendi PIN'i veya Süper Admin
    if p_pin <> v_existing_pin and p_pin <> v_admin_pin then
      raise exception 'Yetkisiz işlem (Hatalı PIN)';
    end if;
  end if;

  insert into public.businesses (id, slug, pin, active, data)
  values (
    v_id,
    p_business->>'slug',
    coalesce(p_business->>'pin', v_existing_pin, '1234'),
    coalesce((p_business->>'active')::boolean, true),
    p_business
  )
  on conflict (id) do update set
    slug = excluded.slug,
    pin = excluded.pin,
    active = excluded.active,
    data = excluded.data;

  return (p_business - 'pin');
end;
$$;

-- G) Süper Admin: İşletme silme
create or replace function public.delete_business_secure(p_admin_pin text, p_business_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_pin text;
begin
  select value into v_admin_pin from public.app_secrets where key = 'admin_pin';
  if p_admin_pin <> v_admin_pin then
    raise exception 'Yetkisiz işlem';
  end if;
  delete from public.businesses where id = p_business_id;
end;
$$;

-- RPC izinleri (anon kullanıcı yalnız bu güvenli fonksiyonları çağırabilir)
grant execute on function public.get_public_businesses() to anon, authenticated;
grant execute on function public.get_busy_slots(text, text) to anon, authenticated;
grant execute on function public.create_booking(text, text, text, text, text, text, timestamptz, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.panel_get_appointments(text, text) to anon, authenticated;
grant execute on function public.panel_update_status(text, text, text, text) to anon, authenticated;
grant execute on function public.panel_reschedule_appointment(text, text, text, text, text, text, timestamptz, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.upsert_business_secure(text, jsonb) to anon, authenticated;
grant execute on function public.delete_business_secure(text, text) to anon, authenticated;
