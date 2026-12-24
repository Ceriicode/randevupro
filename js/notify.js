// Ücretsiz Anlık Telefon Push Bildirimi (ntfy.sh) + Tarayıcı/PWA Bildirimi + Web Audio Zil Sesi

export function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.26);
    });
  } catch {}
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

export function showLocalNotification(title, body) {
  playChime();
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {}
  }
}

/**
 * 0 TL Anlık Mobil Push Bildirimi (ntfy.sh)
 * Esnaf veya müşteri ücretsiz ntfy uygulamasında kanala abone olduğunda
 * tarayıcı kapalı olsa bile telefonuna anında sesli bildirim düşer.
 */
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
  const rand = Math.random().toString(36).slice(2, 6);
  return `randevupro-${clean}-${rand}`;
}
