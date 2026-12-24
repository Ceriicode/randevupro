// Magic UI / Aceternity UI / Motion Primitives esintili sıfır bağımlılıklı efekt motoru

let revealObserver = null;

/**
 * Ekrana giren kart ve bölümleri yumuşak yaylı animasyonla (stagger) gösterir.
 */
export function initScrollReveals(root = document) {
  if (revealObserver) revealObserver.disconnect();
  const targets = root.querySelectorAll('.reveal, .bento-card, .biz-card, .step-card, .stat-card');
  if (!targets.length) return;

  if (!('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('is-visible'));
    return;
  }

  revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

  targets.forEach((el, idx) => {
    el.classList.add('reveal-ready');
    el.style.setProperty('--reveal-delay', `${Math.min((idx % 6) * 55, 280)}ms`);
    revealObserver.observe(el);
  });
}

/**
 * Fareyi takip eden radial spotlight parıltısı (Bento ve İşletme kartları)
 */
export function initSpotlightCards(root = document) {
  const cards = root.querySelectorAll('.bento-card, .biz-card, .stat-card');
  cards.forEach(card => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  });
}

/**
 * Tüm görsel efektleri tek seferde aktif eder (her route render sonrası)
 */
export function activatePageEffects(appEl) {
  if (!appEl) return;
  appEl.classList.remove('view-enter');
  // Reflow tetikle
  void appEl.offsetWidth;
  appEl.classList.add('view-enter');
  initScrollReveals(appEl);
  initSpotlightCards(appEl);
}
