// Veri Katmanı v2: Yerel Demo Modu + Güvenli Supabase RPC Modu (KVKK + Çifte Randevu Korumalı)
import { createSeedData } from './templates.js';
import { buildSlotTimestamps, timeToMins, setSyncStatus } from './utils.js';

const STORAGE_KEY = 'randevupro_data_v1';
const CONFIG_KEY = 'randevupro_cloud_config_v1';
const ADMIN_PIN_KEY = 'randevupro_admin_pin_v1';

// Canlı yayında tüm cihazların tek ortak ücretsiz Supabase projesine bağlanması:
const DEFAULT_CLOUD_CONFIG = {
  supabaseUrl: 'https://gupoyzutfqjzloccpqas.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd1cG95enV0ZnFqemxvY2NwcWFzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMjc0OTIsImV4cCI6MjExMzcwMzQ5Mn0.h0tPndotb9riXECzM3fTutaYOT50gufB1Bp1qk9iERY'
};

export function getCloudConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
    if (saved && saved.supabaseUrl && saved.supabaseAnonKey) return saved;
  } catch {}
  return DEFAULT_CLOUD_CONFIG;
}

export function saveCloudConfig(supabaseUrl, supabaseAnonKey) {
  const cleanUrl = (supabaseUrl || '').trim().replace(/\/+$/, '');
  const cleanKey = (supabaseAnonKey || '').trim();
  if (!cleanUrl || !cleanKey) {
    localStorage.removeItem(CONFIG_KEY);
    return;
  }
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ supabaseUrl: cleanUrl, supabaseAnonKey: cleanKey }));
}

export function isCloudEnabled() {
  const cfg = getCloudConfig();
  return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
}

export function getAdminPin() {
  return localStorage.getItem(ADMIN_PIN_KEY) || '1453';
}

export function setAdminPin(pin) {
  if (pin && pin.trim().length >= 4) {
    localStorage.setItem(ADMIN_PIN_KEY, pin.trim());
  }
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.businesses) && Array.isArray(parsed.appointments)) {
        return parsed;
      }
    }
  } catch {}
  const seed = createSeedData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function writeLocal(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

async function sbRpc(fnName, payload = {}) {
  const { supabaseUrl, supabaseAnonKey } = getCloudConfig();
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }

  if (!res.ok) {
    const err = new Error(parsed?.message || `Sunucu hatası (${res.status})`);
    err.code = parsed?.code || String(res.status);
    throw err;
  }
  return parsed;
}

// --- PUBLIC API ---

export async function loadPublicBusinesses() {
  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Eşitleniyor...');
    try {
      const rows = await sbRpc('get_public_businesses', {});
      setSyncStatus('synced', 'Eşitlendi');
      return { businesses: Array.isArray(rows) ? rows : [], mode: 'cloud' };
    } catch (e) {
      console.warn('Supabase RPC okuma hatası, yerel moda dönülüyor:', e);
      setSyncStatus('error', 'Eşitleme hatası');
    }
  }
  const local = readLocal();
  setSyncStatus('local', 'Yerel mod');
  return { businesses: local.businesses, mode: 'local' };
}

export async function loadBusySlots(businessId, isoDate) {
  if (isCloudEnabled()) {
    try {
      const rows = await sbRpc('get_busy_slots', { p_business_id: businessId, p_date: isoDate });
      return Array.isArray(rows) ? rows : [];
    } catch (e) {
      console.warn('Dolu slotlar alınamadı:', e);
    }
  }
  const local = readLocal();
  return local.appointments
    .filter(a => a.businessId === businessId && a.date === isoDate && a.status !== 'cancelled')
    .map(a => ({
      start_time: a.time,
      duration: Number(a.totalDuration) || 30,
      staff: a.staff || 'Fark Etmez'
    }));
}

export async function loadPanelAppointments(businessId, pin) {
  if (isCloudEnabled()) {
    const rows = await sbRpc('panel_get_appointments', { p_business_id: businessId, p_pin: pin });
    return Array.isArray(rows) ? rows : [];
  }
  const local = readLocal();
  const biz = local.businesses.find(b => b.id === businessId);
  if (!biz || (pin !== (biz.pin || '1234') && pin !== getAdminPin())) {
    throw new Error('Hatalı PIN kodu');
  }
  return local.appointments.filter(a => a.businessId === businessId);
}

export async function loadAllLocalAppointments() {
  if (isCloudEnabled()) return [];
  return readLocal().appointments;
}

export async function createBooking(business, appointment) {
  const buffer = Number(business.workHours?.bufferMinutes) || 0;
  const { startsAt, endsAt } = buildSlotTimestamps(appointment.date, appointment.time, appointment.totalDuration, buffer);

  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Kaydediliyor...');
    try {
      const res = await sbRpc('create_booking', {
        p_id: appointment.id,
        p_booking_code: appointment.bookingCode,
        p_business_id: appointment.businessId,
        p_staff: appointment.staff || 'Fark Etmez',
        p_date: appointment.date,
        p_time: appointment.time,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_data: appointment
      });
      setSyncStatus('synced', 'Kaydedildi ve eşitlendi');
      return res;
    } catch (e) {
      setSyncStatus('error', 'Kayıt hatası');
      if (e.code === '23P01') {
        const conflict = new Error('Bu saat az önce başka bir müşteri tarafından alındı. Lütfen başka bir saat seçin.');
        conflict.code = 'DOUBLE_BOOKING';
        throw conflict;
      }
      throw e;
    }
  }

  // Yerel modda da çifte randevu (double-booking) engeli
  const data = readLocal();
  const newStart = timeToMins(appointment.time);
  const newEnd = newStart + (Number(appointment.totalDuration) || 30) + buffer;
  const hasConflict = data.appointments.some(a => {
    if (a.businessId !== appointment.businessId || a.date !== appointment.date || a.status === 'cancelled') return false;
    if (appointment.staff && appointment.staff !== 'Fark Etmez' && a.staff !== appointment.staff && a.staff !== 'Fark Etmez') {
      return false;
    }
    const aStart = timeToMins(a.time);
    const aEnd = aStart + (Number(a.totalDuration) || 30) + buffer;
    return newStart < aEnd && newEnd > aStart;
  });

  if (hasConflict && appointment.staff && appointment.staff !== 'Fark Etmez') {
    const conflict = new Error('Seçilen saat ve usta dolu görünüyor. Lütfen başka bir saat seçin.');
    conflict.code = 'DOUBLE_BOOKING';
    throw conflict;
  }

  data.appointments.push(appointment);
  writeLocal(data);
  setSyncStatus('local', 'Cihaza kaydedildi');
  return appointment;
}

export async function updateAppointmentStatus(businessId, pin, appointmentId, status) {
  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Eşitleniyor...');
    try {
      const res = await sbRpc('panel_update_status', {
        p_business_id: businessId,
        p_pin: pin,
        p_appointment_id: appointmentId,
        p_status: status
      });
      setSyncStatus('synced', 'Kaydedildi ve eşitlendi');
      return res;
    } catch (e) {
      setSyncStatus('error', 'Eşitleme hatası');
      throw e;
    }
  }
  const data = readLocal();
  const apt = data.appointments.find(a => a.id === appointmentId && a.businessId === businessId);
  if (apt) {
    apt.status = status;
    writeLocal(data);
  }
  setSyncStatus('local', 'Cihaza kaydedildi');
  return apt;
}

export async function rescheduleAppointment(business, pin, apt, newDate, newTime, newStaff, reason = '') {
  const buffer = Number(business.workHours?.bufferMinutes) || 0;
  const { startsAt, endsAt } = buildSlotTimestamps(newDate, newTime, apt.totalDuration || 30, buffer);
  const updatedApt = {
    ...apt,
    date: newDate,
    time: newTime,
    staff: newStaff || apt.staff || 'Fark Etmez',
    note: reason ? (apt.note ? `${apt.note} | Değişiklik: ${reason}` : `Değişiklik: ${reason}`) : apt.note
  };

  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Güncelleniyor...');
    try {
      const res = await sbRpc('panel_reschedule_appointment', {
        p_business_id: business.id,
        p_pin: pin,
        p_appointment_id: apt.id,
        p_date: updatedApt.date,
        p_time: updatedApt.time,
        p_staff: updatedApt.staff,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_data: updatedApt
      });
      setSyncStatus('synced', 'Kaydedildi ve eşitlendi');
      return res || updatedApt;
    } catch (e) {
      setSyncStatus('error', 'Eşitleme hatası');
      if (e.code === '23P01') {
        const conflict = new Error('Yeni seçilen saatte başka bir randevu var. Lütfen başka saat seçin.');
        conflict.code = 'DOUBLE_BOOKING';
        throw conflict;
      }
      throw e;
    }
  }

  const data = readLocal();
  const idx = data.appointments.findIndex(a => a.id === apt.id && a.businessId === business.id);
  if (idx >= 0) {
    data.appointments[idx] = updatedApt;
    writeLocal(data);
  }
  setSyncStatus('local', 'Cihaza kaydedildi');
  return updatedApt;
}

export async function saveBusinessSecure(pin, business) {
  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Kaydediliyor...');
    try {
      const res = await sbRpc('upsert_business_secure', { p_pin: pin, p_business: business });
      setSyncStatus('synced', 'Kaydedildi ve eşitlendi');
      return res;
    } catch (e) {
      setSyncStatus('error', 'Eşitleme hatası');
      throw e;
    }
  }
  const data = readLocal();
  const idx = data.businesses.findIndex(b => b.id === business.id);
  if (idx >= 0) data.businesses[idx] = business;
  else data.businesses.push(business);
  writeLocal(data);
  setSyncStatus('local', 'Cihaza kaydedildi');
  return business;
}

export async function deleteBusinessSecure(adminPin, businessId) {
  if (isCloudEnabled()) {
    setSyncStatus('syncing', 'Eşitleniyor...');
    try {
      await sbRpc('delete_business_secure', { p_admin_pin: adminPin, p_business_id: businessId });
      setSyncStatus('synced', 'Kaydedildi ve eşitlendi');
      return;
    } catch (e) {
      setSyncStatus('error', 'Eşitleme hatası');
      throw e;
    }
  }
  const data = readLocal();
  data.businesses = data.businesses.filter(b => b.id !== businessId);
  data.appointments = data.appointments.filter(a => a.businessId !== businessId);
  writeLocal(data);
  setSyncStatus('local', 'Cihaza kaydedildi');
}

export async function restoreTwoSampleBusinesses(adminPin) {
  const seed = createSeedData();
  const samples = seed.businesses.slice(0, 2); // Usta Eller Oto Servis & Silivri Pro Detailing
  const sampleIds = new Set(samples.map(b => b.id));
  const sampleApts = seed.appointments.filter(a => sampleIds.has(a.businessId));

  if (isCloudEnabled()) {
    for (const b of samples) {
      await saveBusinessSecure(adminPin, b);
    }
    return samples;
  }

  const data = readLocal();
  for (const sBiz of samples) {
    const idx = data.businesses.findIndex(b => b.id === sBiz.id || b.slug === sBiz.slug);
    if (idx >= 0) data.businesses[idx] = { ...sBiz, active: true };
    else data.businesses.push({ ...sBiz, active: true });
  }
  for (const sApt of sampleApts) {
    if (!data.appointments.some(a => a.id === sApt.id)) {
      data.appointments.push(sApt);
    }
  }
  writeLocal(data);
  setSyncStatus('local', 'Örnek 2 işletme geri yüklendi');
  return samples;
}

export async function resetDemoData(adminPin) {
  const seed = createSeedData();
  writeLocal(seed);
  if (isCloudEnabled()) {
    for (const b of seed.businesses) await saveBusinessSecure(adminPin, b);
    for (const a of seed.appointments) {
      const biz = seed.businesses.find(x => x.id === a.businessId);
      if (biz) {
        try { await createBooking(biz, a); } catch {}
      }
    }
  }
  return seed;
}

export function exportBackupJSON() {
  const data = readLocal();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `randevupro-yedek-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
