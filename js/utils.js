// Yardımcı fonksiyonlar: Tarih, saat slotları (öğle molası + buffer), WhatsApp, takip kodu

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
  no_show: { label: 'Gelmedi', color: '#991b1b', bg: '#fecaca' },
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

export function generateBookingCode() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `RND-${num}`;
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

export function formatServicePrice(service) {
  if (!service) return '';
  const hasPrice = service.price !== '' && service.price !== null && service.price !== undefined && Number(service.price) > 0;
  const unit = (service.priceUnit || '').trim();
  if (!hasPrice) return '';
  const base = formatPrice(service.price);
  return unit ? `${base} / ${unit}` : base;
}

export function formatDuration(mins) {
  const m = Number(mins) || 0;
  if (m <= 0) return '';
  if (m < 60) return `${m} dk`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} sa ${rem} dk` : `${h} saat`;
}

export function formatServiceDuration(service) {
  if (!service) return '';
  const val = Number(service.durationValue);
  const unit = service.durationUnit || 'min';
  if (val > 0) {
    if (unit === 'day') return `${val} gün`;
    if (unit === 'hour') return `${val} saat`;
    return `${val} dk`;
  }
  if (service.durationValue === '' || service.durationValue === null) return '';
  return formatDuration(service.duration);
}

export function serviceSlotMinutes(service) {
  if (!service) return 30;
  const val = Number(service.durationValue);
  const unit = service.durationUnit || 'min';
  if (val > 0) {
    if (unit === 'day') return 60; // Günlük/çok günlük işlerde randevu keşif/teslim slotu 60 dk
    if (unit === 'hour') return Math.min(val * 60, 480);
    return val;
  }
  return Number(service.duration) || 30;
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

export function timeToMins(t) {
  const [h, m] = String(t || '00:00').split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildSlotTimestamps(isoDate, timeStr, durationMins, bufferMins = 0) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0);
  const end = new Date(start.getTime() + ((Number(durationMins) || 30) + (Number(bufferMins) || 0)) * 60000);
  return {
    startsAt: start.toISOString(),
    endsAt: end.toISOString()
  };
}

/**
 * Verilen aralıkta boş personeli bulur; yer yoksa null döner. Sunucudaki _claim_staff ile aynı kural:
 * "Fark Etmez" boştaki gerçek personele atanır, personelsiz dükkanda tek randevu alınır.
 * busy: { start, end, staff } (dakika, tampon süre dahil)
 */
export function findFreeStaff(business, busy, start, end, staff = 'Fark Etmez') {
  const all = (business.staff || []).filter(s => s !== 'Fark Etmez');
  const hits = busy.filter(b => b.start < end && b.end > start);
  if (!all.length) return hits.length ? null : 'Fark Etmez';
  const busyStaff = new Set(hits.map(b => b.staff).filter(s => all.includes(s)));
  const floating = hits.filter(b => !all.includes(b.staff)).length;
  if (busyStaff.size + floating >= all.length) return null;
  if (all.includes(staff)) return busyStaff.has(staff) ? null : staff;
  return all.find(s => !busyStaff.has(s)) || null;
}

/** Tam randevuları ve sunucudan gelen anonim { start_time, duration, staff } kayıtlarını aralığa çevirir. */
export function toBusyRanges(business, entries) {
  const buffer = Number(business.workHours?.bufferMinutes) || 0;
  return (entries || []).filter(a => a.status !== 'cancelled').map(a => {
    const start = timeToMins(a.start_time || a.time);
    return { start, end: start + (Number(a.duration || a.totalDuration) || 30) + buffer, staff: a.staff || 'Fark Etmez' };
  });
}

export function generateTimeSlots(business, isoDate, busyEntries, selectedStaff = 'Fark Etmez', requiredDuration = 30) {
  const wh = business.workHours || {};
  const startM = timeToMins(wh.start || '09:00');
  const endM = timeToMins(wh.end || '19:00');
  const step = Number(wh.slotMinutes) || 30;
  const buffer = Number(wh.bufferMinutes) || 0;
  const breakStartM = wh.breakStart ? timeToMins(wh.breakStart) : null;
  const breakEndM = wh.breakEnd ? timeToMins(wh.breakEnd) : null;
  const now = new Date();
  const nowMins = isoDate === toISODate(now) ? now.getHours() * 60 + now.getMinutes() : -Infinity;
  const busy = toBusyRanges(business, busyEntries);
  const slots = [];

  // İşin tamamı kapanıştan önce bitmeli
  for (let t = startM; t + requiredDuration <= endM; t += step) {
    const end = t + requiredDuration;
    const isPast = t <= nowMins + 15;
    const inBreak = breakStartM !== null && breakEndM !== null && t < breakEndM && end > breakStartM;
    const isBooked = !findFreeStaff(business, busy, t, end + buffer, selectedStaff);
    slots.push({
      time: minsToTime(t),
      disabled: isPast || inBreak || isBooked,
      reason: isPast ? 'Geçti' : inBreak ? 'Mola' : isBooked ? 'Dolu' : 'Müsait'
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

/**
 * Ad Soyad: yalnızca Türkçe harfler ve boşluk + otomatik Türkçe BÜYÜK HARF
 */
export function formatTRNameInput(val = '') {
  return String(val)
    .replace(/[^a-zA-ZçÇğĞıİöÖşŞüÜ\s]/g, '')
    .replace(/\s{2,}/g, ' ')
    .toLocaleUpperCase('tr-TR');
}

/**
 * Telefon: yalnızca rakam, otomatik 0532-941-61-19 biçimi (max 11 rakam)
 */
export function formatTRPhoneInput(val = '') {
  let digits = String(val).replace(/\D/g, '');
  if (digits.startsWith('90') && digits.length > 10) digits = '0' + digits.slice(2);
  if (digits.length > 0 && digits[0] === '5') digits = '0' + digits;
  digits = digits.slice(0, 11);

  const p1 = digits.slice(0, 4);
  const p2 = digits.slice(4, 7);
  const p3 = digits.slice(7, 9);
  const p4 = digits.slice(9, 11);
  return [p1, p2, p3, p4].filter(Boolean).join('-');
}

export function bindNameAndPhoneInputs(nameEl, phoneEl) {
  if (nameEl) {
    nameEl.addEventListener('input', () => {
      const pos = nameEl.selectionStart;
      const formatted = formatTRNameInput(nameEl.value);
      if (nameEl.value !== formatted) {
        nameEl.value = formatted;
        if (pos !== null) nameEl.setSelectionRange(Math.min(pos, formatted.length), Math.min(pos, formatted.length));
      }
    });
  }
  if (phoneEl) {
    phoneEl.setAttribute('inputmode', 'numeric');
    phoneEl.setAttribute('maxlength', '14');
    phoneEl.addEventListener('input', () => {
      phoneEl.value = formatTRPhoneInput(phoneEl.value);
    });
  }
}

/**
 * Google Maps linkinden veya "41.0734, 28.2468" metninden { lat, lng } çıkarır
 */
export function parseCoords(raw = '') {
  const str = String(raw || '').trim();
  if (!str) return null;
  const atMatch = str.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
  const plainMatch = str.match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
  if (plainMatch) return { lat: Number(plainMatch[1]), lng: Number(plainMatch[2]) };
  return null;
}

/**
 * Google Maps, Yandex Navigasyon ve Apple Haritalar ücretsiz yol tarifi linkleri
 */
export function buildNavigationLinks(business) {
  const lat = business?.location?.lat;
  const lng = business?.location?.lng;
  const hasCoords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== '' && lng !== '' && lat !== null && lng !== null;
  const query = encodeURIComponent(`${business?.name || ''} ${business?.address || 'Silivri'}`.trim());

  if (hasCoords) {
    const la = Number(lat);
    const ln = Number(lng);
    return {
      hasCoords: true,
      google: `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}`,
      yandex: `https://yandex.com.tr/maps/?rtext=~${la},${ln}&rtt=auto`,
      apple: `https://maps.apple.com/?daddr=${la},${ln}`
    };
  }
  return {
    hasCoords: false,
    google: `https://www.google.com/maps/search/?api=1&query=${query}`,
    yandex: `https://yandex.com.tr/maps/?text=${query}`,
    apple: `https://maps.apple.com/?q=${query}`
  };
}

export function directionsUrl(business) {
  const links = buildNavigationLinks(business);
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? links.apple : links.google;
}

export function requestBrowserGPS() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Tarayıcınız konum özelliğini desteklemiyor.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }),
      () => reject(new Error('Konum izni alınamadı. Tarayıcı konum iznini açıp tekrar deneyin.')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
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
  if (apt.extra && typeof apt.extra === 'object') {
    const knownLabels = { plate: 'Plaka', vehicle: 'Araç', km: 'KM', visitType: 'Tür', address: 'Adres', device: 'Cihaz', people: 'Kişi/Adet' };
    const customDefs = Array.isArray(business.customFields) ? business.customFields : [];
    for (const [k, v] of Object.entries(apt.extra)) {
      if (!v) continue;
      const def = customDefs.find(f => f.key === k);
      const label = def?.label || knownLabels[k] || k;
      extraParts.push(`${label}: ${v}`);
    }
  }

  const lines = [
    `Merhaba ${business.name}, online randevu oluşturdum:`,
    apt.bookingCode ? `🔖 Kod: ${apt.bookingCode}` : null,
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
  const msg = `Merhaba ${apt.customerName}, ${business.name} randevunuzu hatırlatmak isteriz.${apt.bookingCode ? `\n🔖 Kod: ${apt.bookingCode}` : ''}\n📅 ${formatTurkishDate(apt.date)} saat ${apt.time}\n🛠️ ${serviceNames}${extraText}\n📍 ${business.address}\nDeğişiklik için bu mesaja yanıt verebilirsiniz.`;
  return buildWhatsAppUrl(apt.customerPhone, msg);
}

export function buildConfirmedWhatsApp(business, apt) {
  const serviceNames = apt.services.map(s => s.name).join(', ');
  const extraText = apt.extra?.plate ? `\n🚗 Plaka: ${apt.extra.plate}` : '';
  const msg = `Merhaba ${apt.customerName}, ${business.name} olarak randevunuz ONAYLANDI ✅${apt.bookingCode ? `\n🔖 Takip Kodu: ${apt.bookingCode}` : ''}\n📅 Tarih/Saat: ${formatTurkishDate(apt.date)} · ${apt.time}\n🛠️ İşlem: ${serviceNames}${extraText}\n📍 Adres: ${business.address || '-'}\nSizi bekliyoruz!`;
  return buildWhatsAppUrl(apt.customerPhone, msg);
}

export function buildStatusWhatsApp(business, apt, newStatus) {
  const serviceNames = (apt.services || []).map(s => s.name).join(', ');
  const plateLine = apt.extra?.plate ? `\n🚗 Plaka: ${apt.extra.plate}` : '';
  const codeLine = apt.bookingCode ? `\n🔖 Kod: ${apt.bookingCode}` : '';

  if (newStatus === 'confirmed') {
    return buildConfirmedWhatsApp(business, apt);
  }
  if (newStatus === 'in_progress') {
    const msg = `Merhaba ${apt.customerName}, ${business.name} olarak işleminiz BAŞLADI / İŞLEME ALINDI 🔧${codeLine}${plateLine}\n🛠️ İşlem: ${serviceNames}\nTamamlandığında size tekrar bilgi vereceğiz.`;
    return buildWhatsAppUrl(apt.customerPhone, msg);
  }
  if (newStatus === 'completed') {
    const msg = `Merhaba ${apt.customerName}, ${business.name} olarak işleminiz TAMAMLANDI ✅${codeLine}${plateLine}\n🛠️ İşlem: ${serviceNames}\nBizi tercih ettiğiniz için teşekkür ederiz!`;
    return buildWhatsAppUrl(apt.customerPhone, msg);
  }
  if (newStatus === 'cancelled') {
    const msg = `Merhaba ${apt.customerName}, ${business.name} randevunuz (${formatTurkishDate(apt.date)} · ${apt.time}) İPTAL EDİLDİ ❌${codeLine}\nYeni bir saat planlamak isterseniz bize yanıt verebilir veya online linkimizden yeni randevu alabilirsiniz.`;
    return buildWhatsAppUrl(apt.customerPhone, msg);
  }
  if (newStatus === 'no_show') {
    const msg = `Merhaba ${apt.customerName}, ${business.name} olarak ${formatTurkishDate(apt.date)} saat ${apt.time} randevunuza gelemediğinizi gördük.${codeLine}\nYeni bir tarih/saat belirlemek isterseniz bu mesaja yanıt verebilirsiniz.`;
    return buildWhatsAppUrl(apt.customerPhone, msg);
  }
  return buildReminderWhatsApp(business, apt);
}

export function buildRescheduleWhatsApp(business, apt, oldDate, oldTime, reason = '') {
  const serviceNames = (apt.services || []).map(s => s.name).join(', ');
  const plateLine = apt.extra?.plate ? `\n🚗 Plaka: ${apt.extra.plate}` : '';
  const codeLine = apt.bookingCode ? `\n🔖 Kod: ${apt.bookingCode}` : '';
  const reasonLine = reason ? `\n📝 Not: ${reason}` : '';
  const msg = `Merhaba ${apt.customerName}, ${business.name} randevunuzun tarih/saati GÜNCELLENDİ 📅${codeLine}\n• Eski: ${formatTurkishDate(oldDate)} · ${oldTime}\n• Yeni: ${formatTurkishDate(apt.date)} · ${apt.time}${apt.staff ? `\n👤 İlgili: ${apt.staff}` : ''}\n🛠️ İşlem: ${serviceNames}${plateLine}${reasonLine}\n📍 Adres: ${business.address || '-'}\nUygun değilse bu mesaja yanıt verebilirsiniz.`;
  return buildWhatsAppUrl(apt.customerPhone, msg);
}

export function setSyncStatus(state, message) {
  const pill = document.getElementById('sync-status-badge');
  const textEl = document.getElementById('sync-status-text');
  if (!pill || !textEl) return;
  pill.classList.remove('syncing', 'synced', 'local', 'error');
  if (state) pill.classList.add(state);
  textEl.textContent = message;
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
  }, 3000);
}

/** İşletmenin müşteriyi WhatsApp'tan bilgilendirebileceği adımlar; business.waSteps[key] === false ise kapalı. */
// Yöneticinin dükkan bazında açıp kapattığı özellikler; kayıt yoksa açık sayılır
export const FEATURES = [
  { key: 'look', label: 'İşe özel görünüm', desc: 'Sektöre göre fotoğraf, yazı tipi ve renkler.' },
  { key: 'intro', label: 'Giriş animasyonu', desc: 'Makas, köpük, kepenk, kapı gibi açılış.' },
  { key: 'sound', label: 'Giriş sesi', desc: 'Animasyonla birlikte çalan kısa ses.' },
  { key: 'music', label: 'Arka plan müziği', desc: 'Dükkanın yüklediği MP3 çalar.' }
];
export const hasFeature = (business, key) => business?.features?.[key] !== false;

export const WA_STEPS = [
  { key: 'confirmed', label: 'Onaylandı', desc: 'Randevuyu onayladığınızda veya telefonla gelen randevuyu eklediğinizde' },
  { key: 'in_progress', label: 'İşleme alındı / Hazırlanıyor', desc: 'İşe başladığınızda' },
  { key: 'completed', label: 'Tamamlandı', desc: 'İş bittiğinde' },
  { key: 'reschedule', label: 'Tarih / saat değişti', desc: 'Randevuyu başka zamana aldığınızda' },
  { key: 'cancelled', label: 'İptal edildi', desc: 'Randevuyu iptal ettiğinizde' },
  { key: 'no_show', label: 'Müşteri gelmedi', desc: 'Gelmedi olarak işaretlediğinizde' }
];
export const isWaStepOn = (business, step) => business.waSteps?.[step] !== false;

/** Adım açıksa WhatsApp'ı müşteriye hazır mesajla açar; tarayıcı pencereyi engellerse tek dokunuşluk çubuk çıkar. */
export function goToWhatsApp(business, step, message, url) {
  document.getElementById('wa-prompt')?.remove();
  if (!isWaStepOn(business, step)) return showToast(message);
  const win = window.open(url, '_blank');
  if (win) win.opener = null;
  else showWhatsAppPrompt(message, url);
}

/**
 * Kayıttan sonra WhatsApp'ı kullanıcının kendi dokunuşuyla açan çubuk.
 * (Kayıt beklendikten sonra açılan pencereyi telefon tarayıcıları engelliyor.)
 */
export function showWhatsAppPrompt(message, url) {
  document.getElementById('wa-prompt')?.remove();
  const el = document.createElement('div');
  el.id = 'wa-prompt';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${escapeHtml(message)}</span>
    <a class="btn btn-whatsapp btn-sm" target="_blank" rel="noopener" href="${escapeHtml(url)}">WhatsApp'tan bildir</a>
    <button type="button" aria-label="Kapat">×</button>`;
  const close = () => el.remove();
  el.querySelector('a').addEventListener('click', () => setTimeout(close, 300));
  el.querySelector('button').addEventListener('click', close);
  window.addEventListener('hashchange', close, { once: true });
  document.body.appendChild(el);
}

/**
 * Telefondan veya bilgisayardan seçilen görseli otomatik boyutlandırıp
 * hafif JPEG data URL'sine çevirir (localStorage & Supabase için 0 TL depolama).
 */
export function compressImageFile(file, maxWidth = 960, maxHeight = 600, quality = 0.78) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Lütfen geçerli bir görsel dosyası seçin.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel işlenemedi.'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
