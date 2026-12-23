// Yardımcı fonksiyonlar: Tarih, saat slotları, WhatsApp, ICS takvim, formatlama

export const DAY_NAMES_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
export const DAY_NAMES_FULL = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const MONTH_NAMES = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

export const STATUS_META = {
  pending: { label: 'Onay Bekliyor', color: '#d97706', bg: '#fef3c7' },
  confirmed: { label: 'Onaylandı', color: '#2563eb', bg: '#dbeafe' },
  in_progress: { label: 'İşlemde', color: '#7c3aed', bg: '#ede9fe' },
  completed: { label: 'Tamamlandı', color: '#059669', bg: '#d1fae5' },
  cancelled: { label: 'İptal', color: '#dc2626', bg: '#fee2e2' }
};

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(text = '') {
  const trMap = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'Ç': 'c', 'Ğ': 'g', 'İ': 'i', 'Ö': 'o', 'Ş': 's', 'Ü': 'u' };
  return text
    .split('')
    .map(ch => trMap[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'isletme-' + Math.random().toString(36).slice(2, 6);
}

export function formatPrice(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('tr-TR') + ' ₺';
}

export function formatDuration(mins) {
  const m = Number(mins) || 0;
  if (m < 60) return `${m} dk`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} sa ${rem} dk` : `${h} saat`;
}

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTurkishDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${d} ${MONTH_NAMES[m - 1]} ${DAY_NAMES_FULL[dt.getDay()]}`;
}

export function getNextDays(count = 14, closedDays = []) {
  const days = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const dow = dt.getDay();
    days.push({
      iso: toISODate(dt),
      dayNum: dt.getDate(),
      dayShort: DAY_NAMES_SHORT[dow],
      monthShort: MONTH_NAMES[dt.getMonth()].slice(0, 3),
      isToday: i === 0,
      isTomorrow: i === 1,
      isClosed: closedDays.includes(dow)
    });
  }
  return days;
}

function timeToMins(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateTimeSlots(business, isoDate, existingAppointments, selectedStaff = 'Fark Etmez', requiredDuration = 30) {
  const startM = timeToMins(business.workHours?.start || '09:00');
  const endM = timeToMins(business.workHours?.end || '19:00');
  const step = Number(business.workHours?.slotMinutes) || 30;
  const now = new Date();
  const isToday = isoDate === toISODate(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const activeApts = existingAppointments.filter(
    a => a.businessId === business.id && a.date === isoDate && a.status !== 'cancelled'
  );

  const slots = [];
  for (let t = startM; t + Math.min(requiredDuration, step) <= endM; t += step) {
    const label = minsToTime(t);
    const isPast = isToday && t <= nowMins + 15;

    // Çakışma kontrolü (aynı personel seçiliyse o personelin saatine bak; değilse kapasiteye bak)
    const slotEnd = t + Math.max(requiredDuration, step);
    const overlapping = activeApts.filter(a => {
      const aStart = timeToMins(a.time);
      const aEnd = aStart + (Number(a.totalDuration) || step);
      const overlaps = t < aEnd && slotEnd > aStart;
      if (!overlaps) return false;
      if (selectedStaff && selectedStaff !== 'Fark Etmez') {
        return a.staff === selectedStaff || a.staff === 'Fark Etmez';
      }
      return true;
    });

    const realStaffCount = Math.max(1, (business.staff || []).filter(s => s !== 'Fark Etmez').length);
    const isBooked = selectedStaff && selectedStaff !== 'Fark Etmez'
      ? overlapping.length > 0
      : overlapping.length >= realStaffCount;

    slots.push({
      time: label,
      disabled: isPast || isBooked,
      reason: isPast ? 'Geçti' : isBooked ? 'Dolu' : 'Müsait'
    });
  }
  return slots;
}

export function normalizeTRPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('90') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return '9' + digits;
  if (digits.length === 10 && digits.startsWith('5')) return '90' + digits;
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  const normalized = normalizeTRPhone(phone);
  const encoded = encodeURIComponent(message);
  if (!normalized) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function buildCustomerBookingWhatsApp(business, apt) {
  const serviceNames = apt.services.map(s => s.name).join(', ');
  const extraParts = [];
  if (apt.extra?.plate) extraParts.push(`Plaka: ${apt.extra.plate}`);
  if (apt.extra?.vehicle) extraParts.push(`Araç: ${apt.extra.vehicle}`);
  if (apt.extra?.km) extraParts.push(`KM: ${apt.extra.km}`);
  if (apt.extra?.visitType) extraParts.push(`Tür: ${apt.extra.visitType}`);

  const lines = [
    `Merhaba ${business.name}, online randevu oluşturdum:`,
    `👤 Ad Soyad: ${apt.customerName}`,
    `📅 Tarih/Saat: ${formatTurkishDate(apt.date)} - ${apt.time}`,
    `🛠️ İşlem: ${serviceNames}`,
    apt.staff && apt.staff !== 'Fark Etmez' ? `👨‍🔧 Uzman/Usta: ${apt.staff}` : null,
    ...extraParts,
    apt.note ? `📝 Not: ${apt.note}` : null
  ].filter(Boolean);

  return buildWhatsAppUrl(business.phone, lines.join('\n'));
}

export function buildReminderWhatsApp(business, apt) {
  const serviceNames = apt.services.map(s => s.name).join(', ');
  const extraText = apt.extra?.plate ? ` (${apt.extra.plate})` : '';
  const msg = `Merhaba ${apt.customerName}, ${business.name} randevunuzu hatırlatmak isteriz.\n📅 ${formatTurkishDate(apt.date)} saat ${apt.time}\n🛠️ ${serviceNames}${extraText}\n📍 ${business.address}\nDeğişiklik için bu mesaja yanıt verebilirsiniz.`;
  return buildWhatsAppUrl(apt.customerPhone, msg);
}

export function downloadICS(business, apt) {
  const [y, m, d] = apt.date.split('-').map(Number);
  const [hh, mm] = apt.time.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm);
  const end = new Date(start.getTime() + (Number(apt.totalDuration) || 30) * 60000);

  const fmt = dt =>
    dt.getFullYear() +
    String(dt.getMonth() + 1).padStart(2, '0') +
    String(dt.getDate()).padStart(2, '0') +
    'T' +
    String(dt.getHours()).padStart(2, '0') +
    String(dt.getMinutes()).padStart(2, '0') +
    '00';

  const summary = `${business.name} - ${apt.services.map(s => s.name).join(', ')}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RandevuPro//TR',
    'BEGIN:VEVENT',
    `UID:${apt.id}@randevupro`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${summary}`,
    `LOCATION:${business.address || ''}`,
    `DESCRIPTION:Telefon: ${business.phone || ''}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `randevu-${apt.date}-${apt.time.replace(':', '')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, 2800);
}
