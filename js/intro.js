// Dükkana giriş animasyonu: müşteri kapıdan / kepenkten geçip randevu sayfasına girer.
// Sayfa arkada zaten çizilir; duvardaki açıklık gerçek bir deliktir, arkasında site görünür.
import { escapeHtml, toISODate } from './utils.js';

export const INTRO_KINDS = {
  auto: 'Otomatik (sektöre göre)', door: 'Çelik kapı', shutter: 'Dükkan kepengi', wash: 'Köpüklü yıkama kapısı', barber: 'Berber kapısı',
  curtain: 'Kadife perde', dental: 'Diş kliniği cam kapısı', clinic: 'Klinik çift kapı', none: 'Kapalı'
};

const BY_SECTOR = { sanayi: 'shutter', otoyikama: 'wash', berber: 'barber', guzellik: 'curtain', saglik: 'clinic' };
// Özel işletmelerde ada ve faaliyet alanına bakılır; ilk eşleşen kazanır
const BY_WORD = [
  [/yıkama|oto kuaför|detailing/, 'wash'],
  [/(^|[^a-zçğıöşü])(diş|dent|ortodont)/, 'dental'],
  [/(^|[^a-zçğıöşü])kapı/, 'door'],
  [/berber|erkek kuaför/, 'barber'],
  [/güzellik|kuaför|tırnak|epilasyon|makyaj|estetik/, 'curtain'],
  [/klinik|sağlık|diyet|pilates|fizyo|psikolo|terapi|veteriner/, 'clinic'],
  [/oto|servis|tamir|sanayi|lastik|kaporta/, 'shutter']
];

export function resolveIntro(business) {
  if (business.intro && business.intro !== 'auto') return business.intro;
  const text = `${business.name} ${business.sectorName || ''}`.toLocaleLowerCase('tr');
  const byWord = BY_WORD.find(([re]) => re.test(text))?.[1];
  if (business.sector === 'saglik' && byWord === 'dental') return 'dental';
  return BY_SECTOR[business.sector] || byWord || 'door';
}

/** Müşteri sayfası ilk açıldığında: günde bir kez, "hareketi azalt" açıksa hiç. ?acilis=1 her seferinde gösterir. */
export function maybePlayIntro(business) {
  const kind = resolveIntro(business);
  if (kind === 'none') return;
  const key = `randevupro_intro_${business.id}`;
  const today = toISODate(new Date());
  if (!new URLSearchParams(location.search).has('acilis')) {
    try { if (localStorage.getItem(key) === today) return; } catch { return; }
  }
  playIntro(business, kind, () => { try { localStorage.setItem(key, today); } catch { /* gizli sekme */ } });
}

// move: swing tek kanat · double çift kanat · slide yana kayar · curtain perde toplanır · up yukarı açılır
// Fotoğraflardaki ölçüler (px): hole = açıklık, sign = boş tabela [x1, y1, x2, y2]
const scene = (name, tall, wide) => ({
  tall: { src: `./img/giris-${name}-dikey.webp`, w: 1080, h: 1920, hole: tall[0], sign: tall[1] },
  wide: { src: `./img/giris-${name}-yatay.webp`, w: 1920, h: 1080, hole: wide[0], sign: wide[1] }
});
const SCENES = {
  door: { move: 'swing', ...scene('kapi', [[352, 826, 728, 1638], [110, 505, 970, 701]], [[825, 402, 1095, 977], [655, 175, 1265, 316]]) },
  shutter: { move: 'up', ...scene('kepenk', [[196, 914, 883, 1655], [108, 505, 969, 701]], [[719, 479, 1198, 997], [660, 197, 1260, 336]]) },
  wash: { move: 'up', ...scene('yikama', [[141, 684, 940, 1557], [116, 354, 964, 534]], [[616, 403, 1302, 948], [600, 180, 1320, 312]]) },
  barber: { move: 'swing', ...scene('berber', [[363, 777, 717, 1684], [76, 316, 1004, 510]], [[857, 446, 1063, 959], [688, 168, 1232, 284]]) },
  curtain: { move: 'curtain', ...scene('perde', [[251, 830, 830, 1728], [88, 484, 994, 688]], [[787, 454, 1135, 998], [686, 250, 1237, 371]]) },
  dental: { move: 'slide', ...scene('dis', [[291, 817, 789, 1590], [122, 424, 960, 678]], [[789, 432, 1131, 957], [670, 165, 1250, 338]]) },
  clinic: { move: 'double', ...scene('klinik', [[189, 865, 891, 1694], [158, 520, 922, 696]], [[725, 418, 1196, 975], [703, 188, 1217, 304]]) }
};

export async function playIntro(business, kind, onEnter) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
  document.getElementById('shop-intro')?.remove();

  const vw = window.innerWidth, vh = window.innerHeight;
  const { move } = SCENES[kind];
  const scene = SCENES[kind][vw < vh ? 'tall' : 'wide'];

  // Fotoğraf ekranı kaplar; kapının altı hep görünür kalır
  const s = Math.max(vw / scene.w, vh / scene.h);
  const ox = (vw - scene.w * s) / 2;
  const oy = Math.max(vh - scene.h * s, Math.min((vh - scene.h * s) / 2, vh - (scene.hole[3] + 45) * s));
  const px = ([x1, y1, x2, y2]) => ({ left: ox + x1 * s, top: oy + y1 * s, w: (x2 - x1) * s, h: (y2 - y1) * s });
  const hole = px(scene.hole), sign = px(scene.sign);
  // Dar ekranda tabelanın kenarı taşarsa yazı görünen kısma sığdırılır
  const signLeft = Math.max(sign.left, 6);
  sign.w = Math.min(sign.left + sign.w, vw - 6) - signLeft;
  sign.left = signLeft;
  const right = hole.left + hole.w, bottom = hole.top + hole.h;

  const P = 1200;
  // Açıklık ekranı tamamen kaplayana kadar yürü
  const grow = Math.max(vw / hole.w, vh / hole.h) * 1.3;
  const walk = P * (1 - 1 / grow);

  const el = document.createElement('div');
  el.id = 'shop-intro';
  el.className = `intro-${kind} move-${move}`;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${business.name}: girmek için dokunun`);
  el.tabIndex = 0;
  el.style.cssText = `--w:${hole.w}px;--h:${hole.h}px;--top:${hole.top}px;--left:${hole.left}px;--sh:${sign.h}px;--photo:url("${new URL(scene.src, document.baseURI).href}");--photo-size:${scene.w * s}px ${scene.h * s}px;perspective:${P}px;perspective-origin:50% ${hole.top + hole.h / 2}px`;
  const clip = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${hole.left}px ${hole.top}px, ${hole.left}px ${bottom}px, ${right}px ${bottom}px, ${right}px ${hole.top}px, ${hole.left}px ${hole.top}px)`;
  // Kapının/kepengin parçaları aynı fotoğraftan kesilir
  const part = (cls, x, w) => `<div class="in-part in-photo ${cls}" style="left:${x}px;width:${w}px;background-position:${ox - hole.left - x}px ${oy - hole.top}px"><div class="in-shade"></div></div>`;
  const half = hole.w / 2;
  const parts = move === 'swing' || move === 'up' ? part('in-a', 0, hole.w) : part('in-a', 0, half) + part('in-b', half, half);
  const logo = business.branding?.logo;
  el.innerHTML = `
    <div class="in-world">
      <div class="in-glow"></div>
      <div class="in-bay">${parts}</div>
      <div class="in-jamb in-jamb-l"></div><div class="in-jamb in-jamb-r"></div><div class="in-jamb in-jamb-t"></div>
      <div class="in-wall in-photo" style="background-position:${ox}px ${oy}px;clip-path:${clip}">
        <div class="in-spill" style="top:${bottom}px"></div>
        <div class="in-sign" style="left:${sign.left}px;top:${sign.top}px;width:${sign.w}px;height:${sign.h}px">
          ${logo ? `<img src="${escapeHtml(logo)}" alt="" />` : ''}<span>${escapeHtml(business.name)}</span>
        </div>
      </div>
    </div>
    <div class="in-hint"><span>Girmek için dokunun</span></div>`;
  document.body.appendChild(el);

  // Dükkan adı tabelaya sığana kadar küçülür; uzunsa iki satıra iner
  const label = el.querySelector('.in-sign span');
  const signBox = el.querySelector('.in-sign');
  const fits = () => label.scrollWidth <= label.clientWidth + 1 && label.offsetHeight <= sign.h * 0.8 && signBox.scrollWidth <= signBox.clientWidth + 1;
  let size = Math.round(sign.h * 0.44);
  const twoLines = Math.round(sign.h * 0.3);
  label.style.fontSize = `${size}px`;
  while (!fits() && size > 9) {
    size -= 1;
    if (size === twoLines) label.classList.add('in-long');
    label.style.fontSize = `${size}px`;
  }

  let guard, end, started = false;
  const close = () => {
    clearTimeout(guard);
    window.removeEventListener('hashchange', close);
    window.removeEventListener('resize', rebuild);
    el.remove();
  };
  const skip = () => {
    end?.cancel();
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }).onfinish = close;
    guard = setTimeout(close, 600);
  };
  // Beklerken telefon çevrilirse sahne yeni ekrana göre yeniden kurulur
  const rebuild = () => {
    if (started || (window.innerWidth === vw && Math.abs(window.innerHeight - vh) < 120)) return;
    close();
    playIntro(business, kind, onEnter);
  };
  window.addEventListener('hashchange', close);
  window.addEventListener('resize', rebuild);
  el.addEventListener('wheel', e => e.preventDefault(), { passive: false });

  // Yavaş bağlantıda müşteriyi bekletme: fotoğraf zamanında gelmezse doğrudan siteye geç
  const photo = new Image();
  photo.src = scene.src;
  const ready = await Promise.race([photo.decode().then(() => true, () => false), new Promise(r => setTimeout(r, 1500, false))]);
  if (!el.isConnected) return;
  if (!ready) return skip();
  el.classList.add('in-ready');
  el.focus({ preventScroll: true });

  // İlk dokunuş kapıyı açar, ikincisi animasyonu atlar
  const enter = () => {
    if (started) return skip();
    started = true;
    onEnter?.();
    end = open(el, move, walk);
    end.onfinish = close;
    guard = setTimeout(close, 5000); // animasyon bir nedenle durursa sayfa örtülü kalmasın
  };
  el.addEventListener('click', enter);
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') skip();
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) enter(); }
  });
}

function open(el, move, walk) {
  const go = (sel, frames, delay, duration, easing = 'ease') =>
    el.querySelectorAll(sel).forEach(x => x.animate(frames, { delay, duration, easing, fill: 'both' }));

  go('.in-hint', [{ opacity: 1 }, { opacity: 0 }], 0, 180);
  if (move === 'swing' || move === 'double') {
    // Kilit açılır (hafif aralanma), kısa bir an durur, sonra içeri döner
    const swing = dir => [
      { transform: 'rotateY(0)', easing: 'ease-out' },
      { transform: `rotateY(${3 * dir}deg)`, offset: 0.14, easing: 'cubic-bezier(.5,0,.35,1)' },
      { transform: `rotateY(${86 * dir}deg)` }
    ];
    go('.in-a', swing(1), 80, 1250, 'linear');
    go('.in-b', swing(-1), 80, 1250, 'linear');
    go('.in-shade', [{ opacity: 0 }, { opacity: 0.6 }], 260, 1000);
  } else if (move === 'slide') {
    go('.in-a', [{ transform: 'translateX(0)' }, { transform: 'translateX(-97%)' }], 120, 1150, 'cubic-bezier(.6,0,.25,1)');
    go('.in-b', [{ transform: 'translateX(0)' }, { transform: 'translateX(97%)' }], 120, 1150, 'cubic-bezier(.6,0,.25,1)');
  } else if (move === 'curtain') {
    // Kumaş kenara toplanır, sonunda hafifçe salınır
    const gather = dir => [
      { transform: 'scaleX(1) skewX(0)' },
      { transform: `scaleX(.5) skewX(${2.5 * dir}deg)`, offset: 0.5 },
      { transform: `scaleX(.15) skewX(${-1 * dir}deg)`, offset: 0.88 },
      { transform: 'scaleX(.17) skewX(0)' }
    ];
    go('.in-a', gather(1), 80, 1300, 'cubic-bezier(.45,0,.35,1)');
    go('.in-b', gather(-1), 80, 1300, 'cubic-bezier(.45,0,.35,1)');
    go('.in-shade', [{ opacity: 0 }, { opacity: 0.3 }], 300, 900);
  } else {
    go('.in-a', [
      { transform: 'translateY(0)' }, { transform: 'translateY(-2.5%)', offset: 0.1 }, { transform: 'translateY(-1.6%)', offset: 0.16 },
      { transform: 'translateY(-55%)', offset: 0.62 }, { transform: 'translateY(-97%)' }
    ], 80, 1150, 'cubic-bezier(.4,0,.4,1)');
  }
  go('.in-spill', [{ opacity: 0 }, { opacity: 1 }], 280, 800);
  go('.in-glow', [{ opacity: 1 }, { opacity: 0 }], 910, 700);
  go('.in-world', [{ transform: 'translateZ(0)' }, { transform: `translateZ(${walk}px)` }], 840, 1050, 'cubic-bezier(.55,0,.6,1)');
  return el.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1680, duration: 240, fill: 'both' });
}
