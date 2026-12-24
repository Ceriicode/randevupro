// İşletmeye Özel Yüzen Cam Efektli MP3 Müzik Çalar (Glassmorphism Audio Player)
import { escapeHtml } from './utils.js';

let currentAudio = null;
let currentUrl = '';

export function destroyMusicPlayer() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  currentUrl = '';
  const existing = document.getElementById('floating-music-player');
  if (existing) existing.remove();
}

export function mountMusicPlayer(musicUrl, musicTitle = 'İşletme Müziği') {
  const cleanUrl = (musicUrl || '').trim();
  if (!cleanUrl) {
    destroyMusicPlayer();
    return;
  }

  // Aynı şarkı zaten kuruluysa tekrar sıfırlama
  if (cleanUrl === currentUrl && document.getElementById('floating-music-player')) {
    return;
  }

  destroyMusicPlayer();
  currentUrl = cleanUrl;

  const audio = new Audio(cleanUrl);
  audio.loop = true;
  audio.volume = 0.45;
  currentAudio = audio;

  const dock = document.createElement('div');
  dock.id = 'floating-music-player';
  dock.className = 'music-dock';
  dock.innerHTML = `
    <button type="button" id="music-toggle-btn" class="music-play-btn" aria-label="Müziği çal veya duraklat">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
    </button>
    <div class="music-meta">
      <div class="music-title">${escapeHtml(musicTitle || 'İşletme Müziği')}</div>
      <div class="music-sub" id="music-state-text">Dinlemek için dokun</div>
    </div>
    <div class="music-eq" id="music-eq" aria-hidden="true">
      <span></span><span></span><span></span>
    </div>
  `;
  document.body.appendChild(dock);

  const btn = dock.querySelector('#music-toggle-btn');
  const eq = dock.querySelector('#music-eq');
  const sub = dock.querySelector('#music-state-text');

  const PLAY_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  const PAUSE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';

  function syncUI(playing) {
    btn.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
    eq.classList.toggle('playing', playing);
    dock.classList.toggle('is-playing', playing);
    sub.textContent = playing ? 'Çalıyor...' : 'Duraklatıldı';
  }

  btn.addEventListener('click', async () => {
    try {
      if (audio.paused) {
        await audio.play();
        syncUI(true);
      } else {
        audio.pause();
        syncUI(false);
      }
    } catch {
      sub.textContent = 'Ses oynatılamadı';
    }
  });

  audio.addEventListener('error', () => {
    sub.textContent = 'MP3 yüklenemedi';
    syncUI(false);
  });
}
