-- ============================================================================
-- RandevuPro v3.0.1 — güvenlik ve çifte randevu düzeltmesi
-- Supabase → SQL Editor → tamamını yapıştır → RUN. Tekrar çalıştırmak zararsızdır.
-- Randevular ve işletmeler silinmez. En alttaki sonuç tablosunda yönetici PIN'in görünür:
-- PIN hâlâ herkese açık '1453' ise rastgele 8 haneli yeni bir PIN üretilir, NOT AL.
-- ============================================================================
begin;

do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net yok: telefon bildirimi gönderilmez';
end $$;

-- 1) Yayınlanmış yönetici PIN'ini kapat; PIN'leri işletme verisinin içinden çıkar
update public.app_secrets
set value = substr(translate(gen_random_uuid()::text || gen_random_uuid()::text, '-abcdef', ''), 1, 8)
where key = 'admin_pin' and value = '1453';
update public.businesses set data = data - 'pin' where data ? 'pin';

-- 2) PIN deneme sınırı (IP adresi değil, özeti tutulur)
create table if not exists public.pin_failures (
  scope text not null,
  who text not null,
  at timestamptz not null default now()
);
create index if not exists idx_pin_failures on public.pin_failures (scope, at);
alter table public.pin_failures enable row level security;

create or replace function public._pin_check(p_scope text, p_pin text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_h json := nullif(current_setting('request.headers', true), '')::json;
  v_who text := md5(coalesce(v_h->>'cf-connecting-ip', split_part(v_h->>'x-forwarded-for', ',', 1), '-'));
  v_ok boolean;
begin
  delete from pin_failures where at < now() - interval '1 day';
  if (select count(*) from pin_failures where scope = p_scope and who = v_who and at > now() - interval '15 minutes') >= 8
     or (select count(*) from pin_failures where scope = p_scope and at > now() - interval '1 hour') >= 100 then
    perform set_config('response.status', '429', true);
    return false;
  end if;
  select exists (select 1 from app_secrets where key = 'admin_pin' and value = p_pin)
      or exists (select 1 from businesses where id = p_scope and pin = p_pin) into v_ok;
  if not v_ok then
    -- Hata fırlatılmaz: fırlatılsaydı bu kayıt da geri alınır, sınır hiç çalışmazdı.
    insert into pin_failures (scope, who) values (p_scope, v_who);
    perform set_config('response.status', '401', true);
  end if;
  return v_ok;
end $$;

create or replace function public._pin_error()
returns jsonb language sql stable set search_path = public as $$
  select case when current_setting('response.status', true) = '429'
    then jsonb_build_object('code', 'PIN_LOCKED', 'message', 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.')
    else jsonb_build_object('code', 'PIN_BAD', 'message', 'Hatalı PIN kodu') end;
$$;

-- 3) Boş yer kuralı: "Fark Etmez" boştaki gerçek bir personele atanır,
--    personeli olmayan dükkanda aynı saate tek randevu alınır.
create or replace function public._claim_staff(p_biz text, p_staff text, p_start timestamptz, p_end timestamptz, p_except text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_all text[];
  v_busy text[];
  v_floating int;
  v_pick text;
begin
  perform pg_advisory_xact_lock(hashtext('randevu:' || p_biz));
  select coalesce(array_agg(x order by o), '{}') into v_all
  from businesses b, jsonb_array_elements_text(coalesce(b.data->'staff', '[]'::jsonb)) with ordinality t(x, o)
  where b.id = p_biz and x <> 'Fark Etmez';

  select coalesce(array_agg(distinct staff) filter (where staff = any(v_all)), '{}'),
         count(*) filter (where not staff = any(v_all))
  into v_busy, v_floating
  from appointments
  where business_id = p_biz and status <> 'cancelled' and id <> coalesce(p_except, '')
    and tstzrange(starts_at, ends_at, '[)') && tstzrange(p_start, p_end, '[)');

  if cardinality(v_all) = 0 then
    if v_floating > 0 then raise exception 'Bu saat dolu.' using errcode = '23P01'; end if;
    return 'Fark Etmez';
  end if;
  if cardinality(v_busy) + v_floating >= cardinality(v_all) then
    raise exception 'Bu saat dolu.' using errcode = '23P01';
  end if;
  if p_staff = any(v_all) then
    if p_staff = any(v_busy) then raise exception 'Bu saat dolu.' using errcode = '23P01'; end if;
    return p_staff;
  end if;
  select x into v_pick from unnest(v_all) with ordinality t(x, o) where not x = any(v_busy) order by o limit 1;
  return v_pick;
end $$;

create or replace function public._service_minutes(s jsonb)
returns int language sql immutable as $$
  select case
    when coalesce(nullif(s->>'durationValue', '')::numeric, 0) > 0 then
      case coalesce(s->>'durationUnit', 'min')
        when 'day' then 60
        when 'hour' then least((s->>'durationValue')::numeric * 60, 480)::int
        else (s->>'durationValue')::numeric::int end
    else coalesce(nullif(nullif(s->>'duration', '')::numeric::int, 0), 30) end;
$$;

-- 4) Esnafa telefon bildirimi sunucudan gider. Kanal adı kimseye gösterilmez,
--    mesajda müşteri adı ve telefonu bulunmaz.
create or replace function public._notify_new(p_biz text, p_date text, p_time text, p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_topic text; v_name text;
begin
  select regexp_replace(coalesce(data->>'notifyTopic', ''), '[^a-zA-Z0-9_-]', '', 'g'), data->>'name'
  into v_topic, v_name from businesses where id = p_biz;
  if coalesce(v_topic, '') = '' then return; end if;
  execute 'select net.http_post(url := $1, body := $2)' using 'https://ntfy.sh/', jsonb_build_object(
    'topic', v_topic, 'title', 'Yeni randevu - ' || v_name, 'priority', 4,
    'message', to_char(p_date::date, 'DD.MM.YYYY') || ' ' || p_time || ' / ' || p_code || '. Ayrıntılar panelde.');
exception when others then null; -- bildirim gitmese de randevu kaydolur
end $$;

-- 5) Herkese açık liste: PIN ve bildirim kanalı çıkmaz
create or replace function public.get_public_businesses()
returns setof jsonb language sql security definer set search_path = public as $$
  select (b.data - 'pin' - 'notifyTopic') || jsonb_build_object('active', b.active)
  from businesses b order by b.created_at asc;
$$;

-- 6) Müşteri randevusu: süre, tutar, saat ve durum sunucuda hesaplanır
create or replace function public.create_booking(
  p_id text, p_booking_code text, p_business_id text, p_staff text, p_date text, p_time text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_biz jsonb; v_active boolean; v_wh jsonb; v_services jsonb;
  v_n int; v_min int; v_price numeric; v_start timestamptz; v_end timestamptz;
  v_t time; v_done time; v_phone text; v_staff text; v_data jsonb;
begin
  select data, active into v_biz, v_active from businesses where id = p_business_id;
  if v_active is distinct from true then raise exception 'Bu işletme şu anda randevu kabul etmiyor.'; end if;
  if length(p_data::text) > 6000 then raise exception 'Girilen bilgiler çok uzun.'; end if;

  v_phone := regexp_replace(coalesce(p_data->>'customerPhone', ''), '\D', '', 'g');
  if v_phone !~ '^0[0-9]{10}$' then raise exception 'Geçerli bir telefon numarası girin.'; end if;
  if length(trim(coalesce(p_data->>'customerName', ''))) < 2 then raise exception 'Ad soyad girin.'; end if;

  select count(*), sum(_service_minutes(s)), sum(coalesce(nullif(s->>'price', '')::numeric, 0)),
         jsonb_agg(jsonb_build_object('id', s->'id', 'name', s->'name', 'duration', _service_minutes(s), 'price', s->'price'))
  into v_n, v_min, v_price, v_services
  from jsonb_array_elements(v_biz->'services') s
  where s->>'id' in (select x->>'id' from jsonb_array_elements(p_data->'services') x);
  if v_n = 0 then raise exception 'Lütfen en az bir işlem seçin.'; end if;

  v_wh := v_biz->'workHours';
  v_t := p_time::time;
  v_start := (p_date::date + v_t) at time zone 'Europe/Istanbul';
  if v_start < now() or p_date::date > current_date + 31 then raise exception 'Bu tarih için randevu alınamaz.'; end if;
  if coalesce(v_wh->'closedDays', '[]'::jsonb) @> to_jsonb(extract(dow from p_date::date)::int) then
    raise exception 'İşletme bu gün kapalı.';
  end if;
  if v_t < (v_wh->>'start')::time
     or extract(epoch from v_t) / 60 + v_min > extract(epoch from (v_wh->>'end')::time) / 60 then
    raise exception 'Seçilen işlemler çalışma saatine sığmıyor.';
  end if;
  v_done := v_t + make_interval(mins => v_min);
  if coalesce(v_wh->>'breakStart', '') <> '' and coalesce(v_wh->>'breakEnd', '') <> ''
     and v_t < (v_wh->>'breakEnd')::time and v_done > (v_wh->>'breakStart')::time then
    raise exception 'Seçilen saat mola ile çakışıyor.';
  end if;

  v_end := v_start + make_interval(mins => v_min + coalesce(nullif(v_wh->>'bufferMinutes', '')::int, 0));
  v_staff := _claim_staff(p_business_id, p_staff, v_start, v_end, null);

  -- Sahte randevu sınırı (yukarıdaki kilitten sonra sayılır)
  if (select count(*) from appointments where business_id = p_business_id and status in ('pending', 'confirmed')
        and starts_at > now() and regexp_replace(data->>'customerPhone', '\D', '', 'g') = v_phone) >= 3 then
    raise exception 'Bu numarayla bekleyen 3 randevu var. Lütfen işletmeyi arayın.';
  end if;
  if (select count(*) from appointments where business_id = p_business_id and status = 'pending'
        and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Şu anda çok yoğunuz. Lütfen işletmeyi arayın.';
  end if;

  v_data := p_data || jsonb_build_object('id', p_id, 'bookingCode', p_booking_code, 'businessId', p_business_id,
    'date', p_date, 'time', p_time, 'staff', v_staff, 'services', v_services,
    'totalDuration', v_min, 'totalPrice', v_price, 'status', 'pending');
  insert into appointments (id, booking_code, business_id, staff, date, time, starts_at, ends_at, status, data)
  values (p_id, p_booking_code, p_business_id, v_staff, p_date, p_time, v_start, v_end, 'pending', v_data);
  perform _notify_new(p_business_id, p_date, p_time, p_booking_code);
  return v_data;
end $$;

-- 7) Esnaf paneli
create or replace function public.panel_get_appointments(p_business_id text, p_pin text)
returns setof jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_check(p_business_id, p_pin) then return next _pin_error(); return; end if;
  return query select a.data from appointments a where a.business_id = p_business_id order by a.date, a.time;
end $$;

create or replace function public.panel_get_private(p_business_id text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_check(p_business_id, p_pin) then return _pin_error(); end if;
  return (select jsonb_build_object('notifyTopic', coalesce(data->>'notifyTopic', '')) from businesses where id = p_business_id);
end $$;

-- Telefonla gelen randevu: esnaf çalışma saati dışına da yazabilir, dolu saate yazamaz
create or replace function public.panel_create_booking(p_business_id text, p_pin text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_end timestamptz; v_staff text; v_data jsonb;
begin
  if not _pin_check(p_business_id, p_pin) then return _pin_error(); end if;
  v_start := ((p_data->>'date')::date + (p_data->>'time')::time) at time zone 'Europe/Istanbul';
  select v_start + make_interval(mins => greatest((p_data->>'totalDuration')::int, 5)
      + coalesce(nullif(data->'workHours'->>'bufferMinutes', '')::int, 0))
  into v_end from businesses where id = p_business_id;
  v_staff := _claim_staff(p_business_id, p_data->>'staff', v_start, v_end, null);
  v_data := p_data || jsonb_build_object('businessId', p_business_id, 'staff', v_staff, 'status', 'confirmed');
  insert into appointments (id, booking_code, business_id, staff, date, time, starts_at, ends_at, status, data)
  values (p_data->>'id', p_data->>'bookingCode', p_business_id, v_staff, p_data->>'date', p_data->>'time', v_start, v_end, 'confirmed', v_data);
  return v_data;
end $$;

create or replace function public.panel_update_status(p_business_id text, p_pin text, p_appointment_id text, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_updated jsonb;
begin
  if not _pin_check(p_business_id, p_pin) then return _pin_error(); end if;
  if p_status not in ('pending', 'confirmed', 'in_progress', 'completed', 'no_show', 'cancelled') then
    raise exception 'Geçersiz durum';
  end if;
  update appointments set status = p_status, data = jsonb_set(data, '{status}', to_jsonb(p_status))
  where id = p_appointment_id and business_id = p_business_id returning data into v_updated;
  return v_updated;
end $$;

create or replace function public.panel_reschedule_appointment(
  p_business_id text, p_pin text, p_appointment_id text, p_date text, p_time text, p_staff text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_old appointments; v_start timestamptz; v_end timestamptz; v_staff text; v_updated jsonb;
begin
  if not _pin_check(p_business_id, p_pin) then return _pin_error(); end if;
  select * into v_old from appointments where id = p_appointment_id and business_id = p_business_id;
  if not found then raise exception 'Randevu bulunamadı'; end if;
  v_start := (p_date::date + p_time::time) at time zone 'Europe/Istanbul';
  v_end := v_start + (v_old.ends_at - v_old.starts_at);
  v_staff := _claim_staff(p_business_id, coalesce(p_staff, v_old.staff), v_start, v_end, p_appointment_id);
  update appointments set date = p_date, time = p_time, staff = v_staff, starts_at = v_start, ends_at = v_end,
    data = data || jsonb_build_object('date', p_date, 'time', p_time, 'staff', v_staff, 'note', coalesce(p_data->>'note', ''))
  where id = p_appointment_id returning data into v_updated;
  return v_updated;
end $$;

-- 8) İşletme kaydı: gönderilmeyen PIN ve bildirim kanalı korunur
create or replace function public.upsert_business_secure(p_pin text, p_business jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id text := p_business->>'id';
  v_old businesses; v_admin text; v_new_pin text; v_data jsonb;
begin
  if not _pin_check(v_id, p_pin) then return _pin_error(); end if;
  select value into v_admin from app_secrets where key = 'admin_pin';
  select * into v_old from businesses where id = v_id;
  v_new_pin := coalesce(nullif(trim(p_business->>'pin'), ''), v_old.pin);
  if v_new_pin is null or length(v_new_pin) < 4 then raise exception 'Esnaf PIN en az 4 karakter olmalı'; end if;
  if v_new_pin = v_admin then raise exception 'Bu PIN kullanılamaz, başka bir PIN seçin'; end if;
  v_data := p_business - 'pin';
  if not v_data ? 'notifyTopic' and v_old.data ? 'notifyTopic' then
    v_data := v_data || jsonb_build_object('notifyTopic', v_old.data->'notifyTopic');
  end if;
  insert into businesses (id, slug, pin, active, data)
  values (v_id, p_business->>'slug', v_new_pin, coalesce((p_business->>'active')::boolean, true), v_data)
  on conflict (id) do update set slug = excluded.slug, pin = excluded.pin, active = excluded.active, data = excluded.data;
  return v_data - 'notifyTopic';
end $$;

-- 9) Yönetici
create or replace function public.admin_check(p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_check('admin', p_pin) then return _pin_error(); end if;
  return '{"ok": true}'::jsonb;
end $$;

create or replace function public.admin_change_pin(p_pin text, p_new_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_check('admin', p_pin) then return _pin_error(); end if;
  if length(trim(coalesce(p_new_pin, ''))) < 6 then raise exception 'Yönetici PIN en az 6 karakter olmalı'; end if;
  if exists (select 1 from businesses where pin = trim(p_new_pin)) then raise exception 'Bu PIN kullanılamaz, başka bir PIN seçin'; end if;
  update app_secrets set value = trim(p_new_pin) where key = 'admin_pin';
  return '{"ok": true}'::jsonb;
end $$;

create or replace function public.delete_business_secure(p_admin_pin text, p_business_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _pin_check('admin', p_admin_pin) then return; end if;
  delete from businesses where id = p_business_id;
end $$;

-- 10) İzinler: yardımcı fonksiyonlar dışarıdan çağrılamaz
revoke execute on function public._pin_check(text, text), public._pin_error(), public._service_minutes(jsonb),
  public._claim_staff(text, text, timestamptz, timestamptz, text), public._notify_new(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.panel_get_private(text, text), public.panel_create_booking(text, text, jsonb),
  public.admin_check(text), public.admin_change_pin(text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';

select (select value from public.app_secrets where key = 'admin_pin') as yonetici_pin,
       (select string_agg(data->>'name', ', ') from public.businesses where pin = '1234') as pini_hala_1234_olanlar;
