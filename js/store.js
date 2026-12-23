// Veri Katmanı: LocalStorage (anında ücretsiz) + Opsiyonel Supabase REST (gerçek çoklu cihaz bulut modu)
import { createSeedData } from './templates.js';

const STORAGE_KEY = 'randevupro_data_v1';
const CONFIG_KEY = 'randevupro_cloud_config_v1';
const ADMIN_PIN_KEY = 'randevupro_admin_pin_v1';

// İstersen canlı yayında tüm cihazların ortak Supabase'e bağlanması için buraya sabit anahtarlarını yazabilirsin:
const DEFAULT_CLOUD_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: ''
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

async function sbFetch(path, options = {}) {
  const { supabaseUrl, supabaseAnonKey } = getCloudConfig();
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase hatası (${res.status}): ${errText}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// --- PUBLIC API ---

export async function loadAllData() {
  if (isCloudEnabled()) {
    try {
      const [bizRows, aptRows] = await Promise.all([
        sbFetch('businesses?select=*&order=created_at.asc'),
        sbFetch('appointments?select=*&order=date.asc,time.asc')
      ]);
      return {
        businesses: (bizRows || []).map(r => r.data),
        appointments: (aptRows || []).map(r => r.data),
        mode: 'cloud'
      };
    } catch (e) {
      console.warn('Supabase okuma hatası, yerel moda dönülüyor:', e);
    }
  }
  const local = readLocal();
  return { ...local, mode: 'local' };
}

export async function saveBusiness(business) {
  if (isCloudEnabled()) {
    await sbFetch('businesses?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        id: business.id,
        slug: business.slug,
        data: business
      })
    });
    return business;
  }
  const data = readLocal();
  const idx = data.businesses.findIndex(b => b.id === business.id);
  if (idx >= 0) data.businesses[idx] = business;
  else data.businesses.push(business);
  writeLocal(data);
  return business;
}

export async function deleteBusiness(businessId) {
  if (isCloudEnabled()) {
    await sbFetch(`businesses?id=eq.${encodeURIComponent(businessId)}`, { method: 'DELETE' });
    return;
  }
  const data = readLocal();
  data.businesses = data.businesses.filter(b => b.id !== businessId);
  data.appointments = data.appointments.filter(a => a.businessId !== businessId);
  writeLocal(data);
}

export async function saveAppointment(appointment) {
  if (isCloudEnabled()) {
    await sbFetch('appointments?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        id: appointment.id,
        business_id: appointment.businessId,
        date: appointment.date,
        time: appointment.time,
        status: appointment.status,
        data: appointment
      })
    });
    return appointment;
  }
  const data = readLocal();
  const idx = data.appointments.findIndex(a => a.id === appointment.id);
  if (idx >= 0) data.appointments[idx] = appointment;
  else data.appointments.push(appointment);
  writeLocal(data);
  return appointment;
}

export async function resetDemoData() {
  const seed = createSeedData();
  writeLocal(seed);
  if (isCloudEnabled()) {
    for (const b of seed.businesses) await saveBusiness(b);
    for (const a of seed.appointments) await saveAppointment(a);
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
