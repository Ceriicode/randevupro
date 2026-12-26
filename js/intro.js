// Dükkana giriş: müşteri dokununca gerçek çekim video oynar (kapı, kepenk, köpük, makas...).
// Sayfa arkada zaten çizilir; videonun yeşil alanı silinir, oradan site görünür.
import { escapeHtml, hasFeature, toISODate } from './utils.js';

export const INTRO_KINDS = {
  auto: 'Otomatik (sektöre göre)', door: 'Çelik kapı', shutter: 'Dükkan kepengi', wash: 'Sabun köpüğü', barber: 'Berber makası',
  curtain: 'Kadife perde', dental: 'Diş parıltısı', clinic: 'Buzlu cam kapı', none: 'Kapalı'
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

/** İşin türüne uyan giriş; hiçbir şeye benzemiyorsa undefined. */
export function sectorIntro(business) {
  const text = `${business.name} ${business.sectorName || ''}`.toLocaleLowerCase('tr');
  const byWord = BY_WORD.find(([re]) => re.test(text))?.[1];
  if (business.sector === 'saglik' && byWord === 'dental') return 'dental';
  return BY_SECTOR[business.sector] || byWord;
}

export function resolveIntro(business) {
  if (business.intro && business.intro !== 'auto') return business.intro;
  return sectorIntro(business) || 'door';
}

/** Müşteri sayfası ilk açıldığında: günde bir kez, "hareketi azalt" açıksa hiç. ?acilis=1 her seferinde gösterir. */
export function maybePlayIntro(business) {
  const kind = resolveIntro(business);
  if (kind === 'none' || !hasFeature(business, 'intro')) return;
  const key = `randevupro_intro_${business.id}`;
  const today = toISODate(new Date());
  if (!new URLSearchParams(location.search).has('acilis')) {
    try { if (localStorage.getItem(key) === today) return; } catch { return; }
  }
  playIntro(business, kind, () => { try { localStorage.setItem(key, today); } catch { /* gizli sekme */ } });
}

const CLIPS = { door: 'celik', shutter: 'metal', wash: 'kopuk', barber: 'makas', curtain: 'kadife', dental: 'parilti', clinic: 'buzlu' };

export async function playIntro(business, kind, onEnter) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
  document.getElementById('shop-intro')?.remove();

  const vw = window.innerWidth, vh = window.innerHeight;
  const sound = hasFeature(business, 'sound') && business.introSound !== false;
  const stage = clipStage(business, kind, vw, vh, sound);
  const { el } = stage;
  el.id = 'shop-intro';
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${business.name}: girmek için dokunun`);
  el.tabIndex = 0;
  el.insertAdjacentHTML('beforeend', '<div class="in-hint"><span>Girmek için dokunun</span></div>');
  document.body.appendChild(el);
  stage.fitName();

  let guard, started = false;
  const close = () => {
    clearTimeout(guard);
    window.removeEventListener('hashchange', close);
    window.removeEventListener('resize', rebuild);
    stage.stop?.();
    el.remove();
  };
  const skip = () => {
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

  // Yavaş bağlantıda müşteriyi bekletme: görüntü zamanında gelmezse doğrudan siteye geç
  const ready = await Promise.race([stage.ready.then(() => true, () => false), new Promise(r => setTimeout(r, 2500, false))]);
  if (!el.isConnected) return;
  if (!ready) return skip();
  el.classList.add('in-ready');
  el.focus({ preventScroll: true });

  // İlk dokunuş kapıyı açar, ikincisi animasyonu atlar
  const enter = () => {
    if (started) return skip();
    started = true;
    onEnter?.();
    el.querySelector('.in-hint').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'both' });
    stage.open(close);
    guard = setTimeout(close, 6500); // animasyon bir nedenle durursa sayfa örtülü kalmasın
  };
  el.addEventListener('click', enter);
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') skip();
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) enter(); }
  });
}

/** Dükkan adı kutusuna sığana kadar küçülür; uzunsa iki satıra iner. */
function fitName(el, h, ratio) {
  const label = el.querySelector('.in-sign span');
  const box = el.querySelector('.in-sign');
  const fits = () => label.scrollWidth <= label.clientWidth + 1 && label.offsetHeight <= h * 0.8 && box.scrollWidth <= box.clientWidth + 1;
  let size = Math.round(h * ratio);
  const twoLines = Math.round(h * 0.3);
  label.style.fontSize = `${size}px`;
  while (!fits() && size > 9) {
    size -= 1;
    if (size === twoLines) label.classList.add('in-long');
    label.style.fontSize = `${size}px`;
  }
}

function clipStage(business, kind, vw, vh, sound) {
  const base = `./img/giris-${CLIPS[kind]}-${vw < vh ? 'dikey' : 'yatay'}`;
  const el = document.createElement('div');
  el.className = `intro-clip intro-${kind}`;
  const h = Math.min(vh * 0.2, vw * 0.3, 190);
  const logo = business.branding?.logo;
  el.innerHTML = `<canvas></canvas><div class="in-sign" style="height:${h}px;--sh:${h}px">${logo ? `<img src="${escapeHtml(logo)}" alt="" />` : ''}<span>${escapeHtml(business.name)}</span></div>`;

  const canvas = el.querySelector('canvas');
  const draw = greenScreen(canvas, vw, vh);
  const poster = new Image();
  poster.src = `${base}.webp`;
  const video = document.createElement('video');
  video.muted = !sound;
  video.volume = 0.6;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = `${base}.mp4`;
  video.load();

  let raf = 0;
  return {
    el,
    fitName: () => fitName(el, h, 0.5),
    ready: poster.decode().then(() => { if (!draw) throw new Error('WebGL yok'); draw(poster); }),
    stop: () => { cancelAnimationFrame(raf); video.pause(); video.removeAttribute('src'); video.load(); },
    open: close => {
      const fade = () => {
        video.onended = video.onerror = null;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' }).onfinish = close;
      };
      const slow = setTimeout(fade, 2500); // video hâlâ inmediyse bekletme
      video.onplaying = () => {
        clearTimeout(slow);
        el.classList.add('in-open');
        el.querySelector('.in-sign').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'both' });
        const tick = () => { draw(video); raf = requestAnimationFrame(tick); };
        tick();
      };
      video.onended = fade;
      video.onerror = () => { clearTimeout(slow); fade(); };
      video.play()
        .catch(() => { video.muted = true; return video.play(); }) // sesli oynatma engellenirse sessiz
        .catch(() => { clearTimeout(slow); fade(); });
    }
  };
}

/** Resmi/video karesini yeşili saydam yaparak çizer; ekranı kaplar, ortalar. WebGL yoksa null döner. */
function greenScreen(canvas, vw, vh) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  const add = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  };
  add(gl.VERTEX_SHADER, `attribute vec2 p; uniform vec2 fit; varying vec2 uv;
    void main() { uv = vec2(p.x, -p.y) * fit * .5 + .5; gl_Position = vec4(p, 0., 1.); }`);
  add(gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 uv; uniform sampler2D tex;
    void main() {
      vec3 c = texture2D(tex, uv).rgb;
      float other = max(c.r, c.b);
      float a = 1. - smoothstep(.07, .22, c.g - other);
      c.g = min(c.g, (c.r + c.b) * .5 + .015);
      gl_FragColor = vec4(c * a, a);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const fit = gl.getUniformLocation(program, 'fit');
  return source => {
    const w = source.videoWidth || source.naturalWidth, h = source.videoHeight || source.naturalHeight;
    if (!w) return;
    const s = Math.max(vw / w, vh / h);
    gl.uniform2f(fit, vw / (w * s), vh / (h * s));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
