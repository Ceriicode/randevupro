// Ücretsiz Anlık Telefon Push Bildirimi (ntfy.sh) + Tarayıcı/PWA Bildirimi + 4 Seçenekli Web Audio Zil Sesi

export const SOUND_OPTIONS = [
  { id: 'chime', name: 'Klasik Resepsiyon Çanı', desc: 'Net ve yumuşak çift nota' },
  { id: 'shop', name: 'Dükkan Kapı Zili', desc: 'Üçlü yükselen neşeli tını' },
  { id: 'cash', name: 'Sipariş / Kasa Zili', desc: 'Dikkat çekici parlak çift ding' },
  { id: 'crystal', name: 'Yumuşak Kristal', desc: 'Sakin ve modern akustik ton' },
  { id: 'mute', name: 'Sessiz', desc: 'Yalnızca ekranda bildirim' }
];

const SOUND_KEY_PREFIX = 'randevupro_sound_v1_';

export function getSelectedSound(businessId = 'default') {
  return localStorage.getItem(SOUND_KEY_PREFIX + businessId) || 'chime';
}

export function setSelectedSound(businessId = 'default', soundId = 'chime') {
  localStorage.setItem(SOUND_KEY_PREFIX + businessId, soundId);
}

function playNotes(notes, type = 'sine', peak = 0.2) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    notes.forEach(({ freq, delay, dur, wave }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave || type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    });
  } catch {}
}

export function playSound(soundId = 'chime') {
  if (soundId === 'mute') return;
  if (soundId === 'shop') {
    playNotes([
      { freq: 523.25, delay: 0, dur: 0.22 },
      { freq: 659.25, delay: 0.12, dur: 0.22 },
      { freq: 783.99, delay: 0.24, dur: 0.36 }
    ], 'triangle', 0.22);
    return;
  }
  if (soundId === 'cash') {
    playNotes([
      { freq: 1174.66, delay: 0, dur: 0.16, wave: 'triangle' },
      { freq: 1567.98, delay: 0.11, dur: 0.34, wave: 'sine' }
    ], 'sine', 0.22);
    return;
  }
  if (soundId === 'crystal') {
    playNotes([
      { freq: 587.33, delay: 0, dur: 0.42 },
      { freq: 880.0, delay: 0.18, dur: 0.52 }
    ], 'sine', 0.14);
    return;
  }
  // Varsayılan: chime (Klasik Resepsiyon Çanı)
  playNotes([
    { freq: 660, delay: 0, dur: 0.24 },
    { freq: 880, delay: 0.14, dur: 0.32 }
  ], 'sine', 0.2);
}

export function playChime(businessId = 'default') {
  playSound(getSelectedSound(businessId));
}

export async function requestBrowserNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showLocalNotification(title, body, businessId = 'default') {
  playChime(businessId);
  if ('Notification' in window && Notification.permission === 'granted') {
    // Android yalnız service worker üzerinden bildirime izin veriyor
    navigator.serviceWorker?.ready
      .then(reg => reg.showNotification(title, { body }))
      .catch(() => {});
  }
}

export async function sendNtfyPush(topic, title, message, priority = 'high') {
  const cleanTopic = String(topic || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanTopic) return false;
  try {
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(cleanTopic)}`, {
      method: 'POST',
      headers: {
        Title: title.replace(/[^\x20-\x7E]/g, ''),
        Priority: priority,
        Tags: 'calendar,bell'
      },
      body: message
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function generateDefaultNotifyTopic(slug = 'isletme') {
  const clean = String(slug).replace(/[^a-z0-9-]/gi, '').slice(0, 20) || 'isletme';
  const rand = randomToken();
  return `randevupro-${clean}-${rand}`;
}

/** Tahmin edilemeyen kanal eki: ntfy kanallarını adını bilen herkes okuyabilir. */
export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join('');
}
