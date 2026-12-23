-- RandevuPro — Ücretsiz Supabase Bulut Veritabanı Şeması
-- Kullanım: supabase.com'da ücretsiz proje aç -> SQL Editor -> Bu dosyanın tamamını yapıştır ve RUN de.

create table if not exists businesses (
  id text primary key,
  slug text unique not null,
  data jsonb not null,
  created_at timestamptz default now()
);

create table if not exists appointments (
  id text primary key,
  business_id text not null references businesses(id) on delete cascade,
  date text not null,
  time text not null,
  status text not null default 'pending',
  data jsonb not null,
  created_at timestamptz default now()
);

create index if not exists idx_appointments_business_date on appointments (business_id, date);

-- Basit başlangıç erişim politikası (MVP için anon key ile okuma/yazma)
alter table businesses enable row level security;
alter table appointments enable row level security;

drop policy if exists "public_all_businesses" on businesses;
create policy "public_all_businesses" on businesses for all using (true) with check (true);

drop policy if exists "public_all_appointments" on appointments;
create policy "public_all_appointments" on appointments for all using (true) with check (true);
