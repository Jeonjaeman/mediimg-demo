/* MEDIIMG demo 05 v3 — one-page main: sequence hero → history → NeuFlow block → FloCal block → numbers → evidence → FAQ → contact.
   The product blocks (.prod) are the former product pages merged in (12/01 고객 요청); their modules are ported from sub.js. */
import { FrameSequence } from '../shared/frameseq.js';

const { gsap, ScrollTrigger } = window;
/* the English pages (en/*.html) are built from these pages by _build_en.py; the few strings set from script follow the page language */
const EN = document.documentElement.lang === 'en';
const L = (ko, en) => (EN ? en : ko);
const asset = (p) => new URL(p, import.meta.url).href;   // paths are written from this file's folder, so they also hold under en/
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const pad = (n, l = 2) => String(n).padStart(l, '0');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mqDesk = matchMedia('(min-width: 900px)');
const root = document.documentElement;

/* Horizontal product blocks (12/07 고객 요청): on desktop each product block (.prod) sticks to the viewport and its screens (.hxs)
   slide left as the page scrolls. Everything that used to be tied to a vertical position inside a block (reveals, the sub menu,
   the pinned SIG / 3-step stages) is driven by the block's own progress instead — see "product blocks" below.
   Phones, tablets and reduced motion keep the plain vertical page. Crossing the breakpoint reloads, so one mode runs at a time. */
const mqHx = matchMedia('(min-width: 1100px) and (prefers-reduced-motion: no-preference)');
const HX = root.classList.contains('hx-page') && mqHx.matches && !reduce;
mqHx.addEventListener('change', () => location.reload());
const inHx = (el) => HX && !!el.closest('.prod__track');
const hxHold = {};                       // name -> (progress 0..1) => void   : stages scrubbed while their screen is held
const hxHooks = new Map();               // screen -> { enter: [fn], show: [fn(on)] }
const onHx = (el, type, fn) => {
  const scr = el.closest('.hxs');
  if (!hxHooks.has(scr)) hxHooks.set(scr, { enter: [], show: [] });
  hxHooks.get(scr)[type].push(fn);
};
let hxY = () => 0;                       // (screen, holdProgress) => page scroll position; set by the product block engine
const hxBlocks = [];
const HX_HOLD = { tech: 1.7, proc: 1.5 };   // held stretch, in units of one screen's scroll

/* ---------------------------------------------------------------- smooth scroll */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new window.Lenis({ lerp: 0.11 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const scrollToY = (y) => (lenis ? lenis.scrollTo(y, { duration: 1.4 }) : window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }));

/* ---------------------------------------------------------------- hero : sequence → real screen */
const FRAMES = 121;
const SEQ_END = 0.55;                 // the 121 frames play over the first 55% of the hero scroll
const REAL_W = 1544, REAL_H = 1085;   // result_roi_1116.webp (고객 11/16 교체본)

const hero = $('#hero');
const stage = $('.hero__stage');
const canvas = $('#seq');
const realImg = $('#heroReal');
const heroCopy = $('#heroCopy');
const loader = $('#loader'), loaderNum = $('#loaderNum'), loaderBar = $('#loaderBar');

/* The shared player is used as-is; this wrapper only caps parallel requests and retries a frame that failed to arrive. */
class SpecimenSequence extends FrameSequence {
  constructor(opts) { super(opts); this._busy = 0; this._queue = []; }
  async _loadOne(i) {
    if (this._busy >= 4) await new Promise((r) => this._queue.push(r)); else this._busy++;
    try {
      for (let attempt = 0; attempt < 4 && !this.images[i]; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 400 * attempt));
        await super._loadOne(i);
      }
    } finally {
      const next = this._queue.shift();
      if (next) next(); else this._busy--;
    }
  }
}

const seq = new SpecimenSequence({
  canvas,
  count: FRAMES,
  url: (i) => asset(`../assets/seq/specimen_v3/${pad(i + 1, 4)}.webp`),   // v3.1: out-of-focus fragments removed (고객 의견 1)
  fit: 'cover',
  background: '#02050c',
  maxDpr: 1.5,
  onProgress: (loaded, total) => {
    const r = loaded / total;
    loaderNum.textContent = pad(Math.round(r * 100), 3);
    loaderBar.style.transform = `scaleX(${r})`;
  },
});

/* measured ROI segments on the result screen, in pixels of the 1544×1085 image (lower part of the coloured segments so the dots do not cover the labels printed on the capture; values from the output table, 11/16) */
const PINS = { icar: [663, 722], ical: [917, 734], ba: [802, 692] };
const pinEls = $$('.pin').map((el) => ({ el, key: el.dataset.pin }));
const hudFrame = $('#hudFrame'), hudMode = $('#hudMode');

let geo = { s: 1, ox: 0, oy: 0 };
let heroP = 0, lastFrame = -1;

/* The result screen is placed by script so the measured segments (ICA pins sit at y=1000 of 1136) stay clear of the bottom edge:
   desktop — fitted inside the stage with headroom for the statement, bottom margin for the labels, nudged right of centre;
   mobile — contained, centred. The same box drives the pin positions. */
function measureHero() {
  const W = stage.clientWidth, H = stage.clientHeight;
  let s, ox, oy;
  if (mqDesk.matches) {
    const top = Math.max(76, H * 0.085), bottom = Math.max(84, H * 0.095);
    s = Math.min((W - 2 * 24) / REAL_W, (H - top - bottom) / REAL_H);
    ox = (W - REAL_W * s) * 0.56;
    oy = H - bottom - REAL_H * s;
  } else {
    s = Math.min(W / REAL_W, H / REAL_H);
    ox = (W - REAL_W * s) * 0.5;
    // mobile: keep the screen below the statement + description (11/16 설명문 추가), but leave room for the pin labels
    const copyBottom = heroCopy ? heroCopy.offsetTop + heroCopy.offsetHeight + 14 : 0;
    const free = H - 64 - copyBottom - REAL_H * s;   // 64px below for the pin labels and the caption
    oy = free >= 0 ? copyBottom + free * 0.5 : H - REAL_H * s - 64;
  }
  geo = { s, ox, oy };
  realImg.style.left = `${ox.toFixed(1)}px`;
  realImg.style.top = `${oy.toFixed(1)}px`;
  realImg.style.width = `${(REAL_W * s).toFixed(1)}px`;
  realImg.style.height = `${(REAL_H * s).toFixed(1)}px`;
}

function renderHero(p) {
  heroP = p;
  seq.draw(clamp(p / SEQ_END, 0, 1));
  for (const { el, key } of pinEls) {
    const k = PINS[key];
    el.style.transform = `translate3d(${(geo.ox + k[0] * geo.s).toFixed(1)}px,${(geo.oy + k[1] * geo.s).toFixed(1)}px,0)`;
  }
  const f = Math.round(clamp(p / SEQ_END, 0, 1) * (FRAMES - 1)) + 1;
  if (f !== lastFrame) {
    lastFrame = f;
    hudFrame.textContent = `FRAME ${pad(f, 3)}/${FRAMES}`;
    hudMode.textContent = p > 0.56 ? 'RESULT · REAL' : 'RENDER';
  }
}

/* scroll choreography of the sticky stage (timeline positions == scroll progress 0..1) */
const heroTl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
/* while the title is up the rendered vessel sits lower-right of the copy (고객 의견 2); it drifts back to centre as the sequence plays */
/* mobile (고객 모바일 의견 ①, 11/13): the vessel starts in the lower part of the screen so it does not run behind the copy */
const VESSEL_OFF = () => (mqDesk.matches ? { xPercent: 22, yPercent: 9, scale: 1.12 } : { xPercent: 8, yPercent: 30, scale: 1.02 });
gsap.set(canvas, VESSEL_OFF());
heroTl
  .fromTo(canvas, VESSEL_OFF(), { xPercent: 0, yPercent: 0, scale: 1, duration: 0.3, ease: 'power1.inOut', immediateRender: false }, 0)
  // A → out
  .to('.hero__foot', { autoAlpha: 0, y: 24, duration: 0.05 }, 0.05)
  .to('.hero__head', { autoAlpha: 0, y: -46, duration: 0.07 }, 0.07)
  .to('.hero__scrim--a', { autoAlpha: 0, duration: 0.08 }, 0.1)
  // B → in
  .to('.hero__dim', { opacity: 0.3, duration: 0.08 }, 0.14)
  .to('.hero__scrim--b', { opacity: 1, duration: 0.07 }, 0.15)
  .fromTo('.hud', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03 }, 0.16)
  .fromTo('.hero__kicker', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.03 }, 0.17)
  .fromTo('.hero__stmt .ln > span', { yPercent: 112 }, { yPercent: 0, duration: 0.05, stagger: 0.012, ease: 'power3.out' }, 0.175)
  .fromTo('.hero__desc', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.04 }, 0.2)
  // render → real result screen
  .fromTo(realImg, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }, 0.5)
  .to(canvas, { autoAlpha: 0, duration: 0.1 }, 0.52)   // the result screen is smaller than the stage; the render must not show around it
  .to('.hero__dim', { opacity: 0.12, duration: 0.1 }, 0.52)
  .fromTo('.hero__src', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.04 }, 0.6)
  .fromTo('.pin__in', { autoAlpha: 0, scale: 0.3 }, { autoAlpha: 1, scale: 1, duration: 0.04, stagger: 0.03, ease: 'back.out(2.2)' }, 0.64)
  .set({}, {}, 1);

const heroST = ScrollTrigger.create({
  trigger: hero,
  start: 'top top',
  end: 'bottom bottom',
  scrub: true,
  animation: heroTl,
  onUpdate: (self) => renderHero(self.progress),
  onRefresh: (self) => { measureHero(); renderHero(self.progress); },
});
window.addEventListener('resize', () => { measureHero(); renderHero(heroP); });
mqDesk.addEventListener('change', () => { gsap.set(canvas, heroP < 0.3 ? VESSEL_OFF() : { xPercent: 0, yPercent: 0, scale: 1 }); heroTl.invalidate(); });

/* ---------------------------------------------------------------- loader + intro */
const introTitle = $$('.hero__title .ln > span');
const introFade = ['.hero__btn', '.hero__sub', '.hero__scroll'];
if (!reduce) {
  gsap.set(introTitle, { yPercent: 112 });
  gsap.set(introFade, { autoAlpha: 0, y: 18 });
}
let loaderDone = false;
function finishLoader() {
  if (loaderDone) return;
  loaderDone = true;
  loader.classList.add('is-done');
  measureHero();
  renderHero(heroST.progress);
  if (!reduce) {
    gsap.to(introTitle, { yPercent: 0, duration: 1.25, ease: 'expo.out', stagger: 0.1, delay: 0.1 });
    gsap.to(introFade, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, delay: 0.55 });
  }
}
setTimeout(finishLoader, 2300);
Promise.all([seq.load(), new Promise((r) => setTimeout(r, 650))]).then(finishLoader, finishLoader);

/* ---------------------------------------------------------------- header + in-page navigation */
const hd = $('#hd'), burger = $('#burger'), mnav = $('#mnav');
let menuOpen = false, lastY = window.scrollY;
$$('section[data-tone]').forEach((sec) => {
  if (inHx(sec)) return;
  ScrollTrigger.create({
    trigger: sec, start: 'top 34px', end: 'bottom 34px',
    onToggle: (self) => { if (self.isActive) hd.dataset.tone = sec.dataset.tone; },
  });
});
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (self) => {
    const y = self.scroll();
    if (Math.abs(y - lastY) < 8) return;
    const hide = y > lastY && y > 140 && !menuOpen;
    hd.classList.toggle('is-hidden', hide);
    root.classList.toggle('hd-off', hide);   // the product sub menus move up to the very top while the header is away
    hd.classList.toggle('is-solid', y > 140 && !menuOpen);
    lastY = y;
  },
});
function setMenu(open) {
  menuOpen = open;
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? L('메뉴 닫기', 'Close Menu') : L('메뉴 열기', 'Open Menu'));
  mnav.classList.toggle('is-open', open);
  mnav.setAttribute('aria-hidden', String(!open));
  if (open) { hd.dataset.prevTone = hd.dataset.tone; hd.dataset.tone = 'dark'; lenis && lenis.stop(); }
  else { hd.dataset.tone = hd.dataset.prevTone || 'dark'; lenis && lenis.start(); }
}
burger.addEventListener('click', () => setMenu(!menuOpen));
$$('a[data-lang]').forEach((a) => ['pointerdown', 'focus', 'click'].forEach((ev) => a.addEventListener(ev, () => { a.href = a.getAttribute('href').split('#')[0] + location.hash; })));   // KR / EN keeps the current anchor
$$('.hd__lang a.is-on, .mnav__lang a.is-on').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));   // already on this language

/* every in-page link (header, mobile menu, hero buttons, footer) scrolls smoothly; the NeuFlow menu lands on the NeuFlow section */
const HD_OFFSET = 0;
function scrollToHash(hash) {
  const target = hash === '#hero' ? null : $(hash);
  let y = target ? target.getBoundingClientRect().top + window.scrollY - HD_OFFSET : 0;
  /* inside a product block the sticky sub menu covers the top of the section; scrolling up also brings the header back */
  const prod = target && target.closest('.prod');
  const scr = target && inHx(target) ? (target.matches('.hxs') ? target : target.closest('.hxs') || $('.hxs', target)) : null;
  if (scr) y = hxY(scr, 0);
  else if (prod && target !== prod && !target.matches('.sh')) {
    const sn = $('.snav', prod).offsetHeight;
    y -= sn + (y - sn < window.scrollY ? hd.offsetHeight : 0);
  }
  if (menuOpen) setMenu(false);
  hd.classList.remove('is-hidden');
  root.classList.remove('hd-off');
  scrollToY(Math.max(0, y));
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.getAttribute('href').length < 2) return;
  const hash = a.getAttribute('href');
  if (!$(hash) && hash !== '#hero') return;
  e.preventDefault();
  scrollToHash(hash);
  history.replaceState(null, '', hash);
});

/* current section → highlighted header item */
const NAV_OF = { history: 'history', neuflow: 'neuflow', flocal: 'flocal', flt: 'evidence', evidence: 'evidence', contact: 'contact' };
const navLinks = $$('.hd__nav .hd__link');
Object.keys(NAV_OF).forEach((id) => {
  const sec = $('#' + id);
  if (!sec) return;
  ScrollTrigger.create({
    trigger: sec, start: 'top 50%', end: 'bottom 50%',
    onToggle: (self) => { if (self.isActive) navLinks.forEach((l) => l.classList.toggle('is-active', (l.dataset.nav || l.getAttribute('href').slice(1)) === NAV_OF[id])); },
  });
});
ScrollTrigger.create({ trigger: hero, start: 'top 50%', end: 'bottom 50%', onToggle: (self) => { if (self.isActive) navLinks.forEach((l) => l.classList.remove('is-active')); } });

/* ---------------------------------------------------------------- generic reveals */
if (!reduce) {
  $$('.js-lines').forEach((h) => {
    const spans = $$('.ln > span', h);
    gsap.set(spans, { yPercent: 112 });
    if (inHx(h)) return;
    ScrollTrigger.create({
      trigger: h, start: 'top 88%', once: true,
      onEnter: () => gsap.to(spans, { yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.09 }),
    });
  });
  const reveals = $$('[data-reveal]');
  gsap.set(reveals, { autoAlpha: 0, y: 28 });
  ScrollTrigger.batch(reveals.filter((el) => !inHx(el)), {
    start: 'top 92%', once: true,
    onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.95, ease: 'power3.out', stagger: 0.08, overwrite: true }),
  });

  /* "from the right" entrances */
  $$('[data-slide="right"]').forEach((el) => {
    if (inHx(el)) { gsap.set(el, { x: 90, autoAlpha: 0 }); return; }
    gsap.fromTo(el, { x: 90, autoAlpha: 0 }, {
      x: 0, autoAlpha: 1, duration: 1.2, ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });
  /* product heroes : title lines rise and the rest fades up when the hero scrolls in */
  $$('.sh').forEach((sh) => {
    const lines = $$('.sh__title .ln > span', sh);
    const rest = $$('.fh__logo, .fh__tags, .sh__tag, .sh__desc, .sh__cert, .sh__btn, .sh__scroll', sh);
    const pick = (sel) => rest.filter((el) => el.matches(sel));
    gsap.set(lines, { yPercent: 112 });
    gsap.set(rest, { autoAlpha: 0, y: 18 });
    const enter = () => {
      gsap.to(pick('.fh__logo, .fh__tags, .sh__tag'), { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1 });
      gsap.to(lines, { yPercent: 0, duration: 1.25, ease: 'expo.out', stagger: 0.1, delay: 0.15 });
      gsap.to(pick('.sh__desc, .sh__cert, .sh__btn, .sh__scroll'), { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, delay: 0.6 });
    };
    if (inHx(sh)) { onHx(sh, 'enter', enter); return; }
    ScrollTrigger.create({ trigger: sh, start: 'top 60%', once: true, onEnter: enter });
    const bg = $('.sh__bg', sh);
    if (bg) gsap.to(bg, { yPercent: 14, ease: 'none', scrollTrigger: { trigger: sh, start: 'top top', end: 'bottom top', scrub: true } });
  });

  /* who : cards unmask + image drift */
  $$('[data-card-reveal]').forEach((card, i) => {
    gsap.fromTo(card, { clipPath: 'inset(100% 0% 0% 0% round 22px)', y: 70 }, {
      clipPath: 'inset(0% 0% 0% 0% round 22px)', y: 0, duration: 1.3, ease: 'expo.out', delay: i * 0.12,
      scrollTrigger: { trigger: card, start: 'top 92%', once: true },
    });
    gsap.fromTo($('.wcard__media', card), { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
}

/* ---------------------------------------------------------------- history timeline : sticky year + progress */
const tl = $('#tl'), tlYearNum = $('#tlYearNum'), tlYearLb = $('#tlYearLb'), tlProg = $('#tlProg');
$$('.tl__group', tl).forEach((g) => {
  ScrollTrigger.create({
    trigger: g, start: 'top 55%', end: 'bottom 55%',
    onToggle: (self) => {
      if (!self.isActive) return;
      tlYearNum.textContent = g.dataset.year;
      tlYearLb.textContent = g.dataset.lb;
      if (!reduce) gsap.fromTo(tlYearNum, { yPercent: 18, autoAlpha: 0.2 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', overwrite: true });
    },
  });
});
ScrollTrigger.create({
  trigger: tl, start: 'top 55%', end: 'bottom 55%', scrub: true,
  onUpdate: (self) => { tlProg.style.transform = `scaleY(${self.progress.toFixed(4)})`; },
});

/* ---------------------------------------------------------------- SIG tech : real screen + floating glass cards + wires */
const mm = gsap.matchMedia();
const outVal = $('#cOut');
const techBars = $$('.bar');

mm.add('(min-width: 1100px) and (prefers-reduced-motion: no-preference)', () => {
  const tStage = $('.tech__stage'), img = $('.tech__visual img'), svg = $('.tech__wires');
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); svg.appendChild(n); return n; };
  const byKey = {};
  const wires = $$('.gc').map((card) => {
    const w = {
      key: card.dataset.gc, inner: $('.gc__in', card), node: $('.gc__node', card),
      anchor: card.dataset.anchor.split(',').map(Number),
      path: mk('path', { pathLength: 1 }), halo: mk('circle', { r: 10, class: 'wire__halo' }), dot: mk('circle', { r: 3.5 }),
    };
    byKey[w.key] = w;
    return w;
  });

  let active = false;
  const layout = () => {
    if (!active) return;
    const sr = tStage.getBoundingClientRect(), ir = img.getBoundingClientRect();
    for (const w of wires) {
      const nr = w.node.getBoundingClientRect();
      const x1 = nr.left + nr.width / 2 - sr.left, y1 = nr.top + nr.height / 2 - sr.top;
      const x2 = ir.left + ir.width * w.anchor[0] - sr.left, y2 = ir.top + ir.height * w.anchor[1] - sr.top;
      const dx = (x2 - x1) * 0.55;
      w.path.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)}C${(x1 + dx).toFixed(1)} ${y1.toFixed(1)} ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
      w.dot.setAttribute('cx', x2); w.dot.setAttribute('cy', y2);
      w.halo.setAttribute('cx', x2); w.halo.setAttribute('cy', y2);
    }
  };
  gsap.ticker.add(layout);

  const tl2 = gsap.timeline({
    defaults: { ease: 'none' },
    paused: HX,
    scrollTrigger: HX ? undefined : {
      trigger: '#sig', start: 'top top', end: 'bottom bottom', scrub: true,
      onToggle: (self) => { active = self.isActive; },
      onRefresh: (self) => { active = true; layout(); active = self.isActive; },
    },
  });
  if (HX) {
    hxHold.tech = (p) => tl2.progress(p);
    onHx(tStage, 'show', (on) => { active = on; });
  }
  tl2.fromTo(img, { scale: 1.08 }, { scale: 1, duration: 0.3 }, 0)
    .fromTo('.tech__visual', { filter: 'brightness(1)' }, { filter: 'brightness(0.62)', duration: 0.14 }, 0.15)
    .to('.tech__copy--a', { autoAlpha: 0, y: -28, duration: 0.07 }, 0.16)
    .fromTo('.tech__copy--b', { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.08, ease: 'power2.out' }, 0.23);

  const order = ['map', 'bars', 'sec', 'out'];
  order.forEach((key, i) => {
    const w = byKey[key], t = 0.2 + i * 0.155;
    tl2.fromTo(w.inner, { autoAlpha: 0, y: 80, scale: 0.9 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.11, ease: 'power3.out' }, t)
      .fromTo(w.path, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.08, ease: 'power1.inOut' }, t + 0.045)
      .fromTo([w.halo, w.dot], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.02 }, t + 0.115);
  });

  const cnt = { out: 0 };
  tl2.fromTo(techBars, { '--g': 0 }, { '--g': 1, duration: 0.1, stagger: 0.012, ease: 'power3.out' }, 0.38)
    .fromTo(cnt, { out: 0 }, { out: 7.177, duration: 0.13, ease: 'power2.out', onUpdate: () => { outVal.textContent = cnt.out.toFixed(3); } }, 0.68)
    .fromTo('.tchip--white', { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.04, ease: 'back.out(2)' }, 0.44)
    .fromTo('.tchip--aqua', { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.04, ease: 'back.out(2)' }, 0.62)
    .set({}, {}, 1);

  return () => {
    gsap.ticker.remove(layout);
    svg.replaceChildren();
    outVal.textContent = '7.177';
  };
});

mm.add('(max-width: 1099px) and (prefers-reduced-motion: no-preference)', () => {
  const inners = $$('.gc__in');
  gsap.set(inners, { autoAlpha: 0, y: 40 });
  ScrollTrigger.batch(inners, {
    start: 'top 92%', once: true,
    onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1 }),
  });
  gsap.fromTo(techBars, { '--g': 0 }, { '--g': 1, duration: 1.1, stagger: 0.08, ease: 'power3.out', scrollTrigger: { trigger: '.gc--bars', start: 'top 88%', once: true } });
});

/* ---------------------------------------------------------------- before / after slider */
const ba = $('#ba'), baRead = $('#baRead'), baRange = $('#baRange');
let baDrag = false, baTween = null;
function setBa(v) {
  const pos = clamp(v, 0, 100);
  ba.style.setProperty('--pos', `${pos.toFixed(2)}%`);
  baRead.textContent = pad(Math.round(100 - pos));
  baRange.value = pos;
}
const baFromEvent = (e) => { const r = ba.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
/* idle "curtain" nudge (고객 의견 6): until the visitor touches the slider, the handle sways a little every few seconds while in view */
const baHint = $('#baHint');
let baIdle = null, baTouched = false;
function baStopIdle() {
  baTouched = true;
  if (baIdle) { baIdle.kill(); baIdle = null; }
  baHint && baHint.classList.add('is-hidden');
}
ba.addEventListener('pointerdown', (e) => {
  baDrag = true; ba.classList.add('is-drag');
  if (baTween) baTween.kill();
  baStopIdle();
  try { ba.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
  setBa(baFromEvent(e));
});
ba.addEventListener('pointermove', (e) => { if (baDrag) setBa(baFromEvent(e)); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => ba.addEventListener(t, () => { baDrag = false; ba.classList.remove('is-drag'); }));
baRange.addEventListener('input', () => { baStopIdle(); setBa(+baRange.value); });
if (reduce) setBa(50);
else {
  const st = { v: 88 };
  setBa(st.v);
  const startIdle = () => {
    if (baTouched || baIdle) return;
    baIdle = gsap.timeline({ repeat: -1, repeatDelay: 2.4, defaults: { ease: 'sine.inOut', onUpdate: () => setBa(st.v) } })
      .to(st, { v: 58, duration: 1.1 })
      .to(st, { v: 36, duration: 1.6 })
      .to(st, { v: 46, duration: 1.0 });
  };
  const baIntro = () => { baTween = gsap.to(st, { v: 46, duration: 2.1, ease: 'power3.inOut', onUpdate: () => setBa(st.v), onComplete: startIdle }); };
  const baShow = (on) => { if (baIdle) baIdle[on ? 'play' : 'pause'](); };
  if (inHx(ba)) { onHx(ba, 'enter', baIntro); onHx(ba, 'show', baShow); }
  else {
    ScrollTrigger.create({ trigger: ba, start: 'top 70%', once: true, onEnter: baIntro });
    ScrollTrigger.create({ trigger: ba, start: 'top 90%', end: 'bottom 10%', onToggle: (self) => baShow(self.isActive) });
  }
}

/* ---------------------------------------------------------------- process : pinned 3-step walkthrough */
const proc = $('.proc');
const pstepEls = $$('.pstep', proc);
const pmEls = $$('.pm', proc);
const procNow = $('.proc__now span', proc);
let curStep = 0;
function setProcStep(i) {
  curStep = i;
  pstepEls.forEach((el, k) => { el.classList.toggle('is-open', k === i); $('.pstep__head', el).setAttribute('aria-expanded', String(k === i)); });
  pmEls.forEach((el, k) => el.classList.toggle('is-on', k === i));
  procNow.textContent = pad(i + 1);
}
let procST = null;
const procScrub = (p) => {
  const sp = clamp(p, 0, 0.9999) * pstepEls.length;
  const idx = Math.floor(sp);
  if (idx !== curStep) setProcStep(idx);
  pstepEls[idx].style.setProperty('--prog', (sp - idx).toFixed(3));
};
if (HX && inHx(proc)) hxHold.proc = procScrub;
else mm.add('(min-width: 1100px) and (prefers-reduced-motion: no-preference)', () => {
  procST = ScrollTrigger.create({ trigger: proc, start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: (self) => procScrub(self.progress) });
  return () => { procST && procST.kill(); procST = null; pstepEls.forEach((el) => el.style.removeProperty('--prog')); };
});
pstepEls.forEach((el, i) => {
  $('.pstep__head', el).addEventListener('click', () => {
    if (hxHold.proc) scrollToY(hxY(proc, (i + 0.5) / pstepEls.length));
    else if (procST) scrollToY(procST.start + (procST.end - procST.start) * ((i + 0.5) / pstepEls.length));
    else setProcStep(i);
  });
});

/* ---------------------------------------------------------------- numbers : count-ups + floating parallax cards */
const fmtCount = (el, v) => Math.round(v).toLocaleString('en-US') + (el.dataset.suffix || '');
$$('[data-count]').forEach((el) => {
  if (reduce) { el.textContent = fmtCount(el, +el.dataset.count); el.dataset.done = '1'; return; }
  const o = { v: 0 };
  ScrollTrigger.create({
    trigger: el, start: 'top 88%', once: true,
    onEnter: () => gsap.to(o, {
      v: +el.dataset.count, duration: 1.8, ease: 'power2.out',
      onUpdate: () => { el.textContent = fmtCount(el, o.v); },
      onComplete: () => { el.textContent = fmtCount(el, +el.dataset.count); el.dataset.done = '1'; },
    }),
  });
});

/* 누적 분석 건수 — 메디이미지 Clinical API(Import 건수) 값.
   API에 CORS 허용이 없어 브라우저가 직접 부르지 않고, 서버(시안은 배포 시점)에서 받아 둔 data/clinical.json을 읽는다.
   파일이 없거나 실패하면 HTML에 적힌 값을 그대로 쓴다. */
(() => {
  const el = $('#importTotal');
  if (!el) return;
  fetch(asset('data/clinical.json'), { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const n = d && Number(d.importTotal);
      if (!(n > 0)) return;
      el.dataset.count = String(n);
      if (el.dataset.done) el.textContent = fmtCount(el, n);
    })
    .catch(() => {});
})();

const flt = $('#flt');
const fltH = $('#fltH');
fltH.innerHTML = fltH.innerHTML.split(/<br\s*\/?>/i)
  .map((line) => line.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' '))
  .join('<br>');
if (reduce) gsap.set('.flt__h .w', { opacity: 1 });
else {
  const travel = () => window.innerHeight * (mqDesk.matches ? 0.78 : 0.16);
  $$('.fc', flt).forEach((el) => {
    const d = parseFloat(el.dataset.depth) || 0.5;
    gsap.fromTo(el, { y: () => (d * travel()) / 2 }, {
      y: () => (-d * travel()) / 2, ease: 'none',
      scrollTrigger: { trigger: flt, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
    });
  });
  gsap.to('.flt__h .w', {
    opacity: 1, ease: 'none', stagger: 0.14,
    scrollTrigger: { trigger: flt, start: 'top 42%', end: '+=92%', scrub: true },
  });
}

/* ---------------------------------------------------------------- evidence carousel */
const track = $('#eviTrack'), prev = $('#eviPrev'), next = $('#eviNext'), eviNow = $('#eviNow');
const papers = $$('.paper', track);
const paperStep = () => (papers.length > 1 ? papers[1].offsetLeft - papers[0].offsetLeft : track.clientWidth);
function syncCarousel() {
  const max = track.scrollWidth - track.clientWidth;
  const x = track.scrollLeft;
  prev.disabled = x <= 2;
  next.disabled = x >= max - 2;
  const idx = x >= max - 2 ? papers.length - 1 : clamp(Math.round(x / paperStep()), 0, papers.length - 1);
  eviNow.textContent = pad(idx + 1);
}
let eviST = null;
const EVI_SPAN = 0.86;   // share of the pinned scroll that drives the track; the rest is a pause on the last card
const moveCarousel = (dir) => {
  if (eviST) {
    // pinned mode: move the page so the horizontal track lands on the next/previous paper.
    // Card positions are the real offsets (the last one is capped at the track end), and the
    // scroll progress is the inverse of the onUpdate mapping (x = progress / EVI_SPAN * dist).
    const dist = track.scrollWidth - track.clientWidth;
    const stops = papers.map((p) => Math.min(p.offsetLeft - papers[0].offsetLeft, dist));
    const cur = -gsap.getProperty(track, 'x');
    let idx = 0;
    for (let i = 0; i < stops.length; i++) if (Math.abs(stops[i] - cur) < Math.abs(stops[idx] - cur)) idx = i;
    const x = stops[clamp(idx + dir, 0, stops.length - 1)];
    scrollToY(eviST.start + (EVI_SPAN * x / dist) * (eviST.end - eviST.start));
    return;
  }
  track.scrollBy({ left: dir * paperStep(), behavior: reduce ? 'auto' : 'smooth' });
};
prev.addEventListener('click', () => moveCarousel(-1));
next.addEventListener('click', () => moveCarousel(1));
track.addEventListener('scroll', syncCarousel, { passive: true });
window.addEventListener('resize', syncCarousel);
syncCarousel();

/* desktop (고객 의견 5): the papers ride the page scroll — the section pins, the track slides left until the last paper is
   fully in view, then the page continues down. Phones keep the native swipe. */
const eviPin = $('#eviPin');
mm.add('(min-width: 1100px) and (prefers-reduced-motion: no-preference)', () => {
  track.classList.add('is-pin');
  const dist = () => Math.max(0, track.scrollWidth - track.clientWidth);
  const syncPinned = (x) => {
    const d = dist();
    prev.disabled = x <= 2;
    next.disabled = x >= d - 2;
    eviNow.textContent = pad((x >= d - 2 ? papers.length - 1 : clamp(Math.round(x / paperStep()), 0, papers.length - 1)) + 1);
  };
  eviST = ScrollTrigger.create({
    trigger: eviPin,
    start: () => `top ${Math.min(0, window.innerHeight - eviPin.offsetHeight - 24)}`,
    end: () => `+=${dist() + window.innerHeight * 0.25}`,
    pin: true, scrub: 0.5, anticipatePin: 1, invalidateOnRefresh: true,
    onUpdate: (self) => {
      const x = Math.round(clamp(self.progress / EVI_SPAN, 0, 1) * dist());
      gsap.set(track, { x: -x });
      syncPinned(x);
    },
  });
  return () => { eviST.kill(); eviST = null; gsap.set(track, { clearProps: 'x' }); track.classList.remove('is-pin'); syncCarousel(); };
});

/* ---------------------------------------------------------------- contact : wordmark fit, back to top, brochure modal */
const wm = $('#wm'), wmText = $('#wmText');
function fitWordmark() {
  const cs = getComputedStyle(wm);
  const avail = wm.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  wmText.style.fontSize = '200px';
  const w = wmText.getBoundingClientRect().width;
  // optical fit: the first glyph's side bearing (≈.079em) and the trailing negative tracking are compensated
  if (w > 0) wmText.style.fontSize = `${(avail / (w / 200 - 0.045)).toFixed(2)}px`;
}
fitWordmark();
window.addEventListener('resize', fitWordmark);
if (!reduce) {
  gsap.fromTo('.wm__text i', { yPercent: 105 }, {
    yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.06,
    scrollTrigger: { trigger: wm, start: 'top 94%', once: true },
  });
}
$('#toTop').addEventListener('click', () => scrollToY(0));

const modal = $('#modalBrochure'), modalForm = $('#brochureForm'), modalMsg = $('#modalMsg');
let modalReturn = null;
function openModal() {
  modalReturn = document.activeElement;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  lenis && lenis.stop();
  document.body.classList.add('is-locked');
  setTimeout(() => $('input', modalForm).focus(), 60);
}
function closeModal() {
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  lenis && lenis.start();
  document.body.classList.remove('is-locked');
  modalReturn && modalReturn.focus && modalReturn.focus();
}
$$('[data-modal="brochure"]').forEach((b) => b.addEventListener('click', openModal));
$$('[data-modal-close]', modal).forEach((b) => b.addEventListener('click', closeModal));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal(); });
modalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!modalForm.checkValidity()) {
    modalMsg.textContent = L('기관명 · 성함 · 이메일과 동의 항목을 확인해 주세요.', 'Check the organization, full name, email address, and consent fields.');
    modalMsg.classList.add('is-err');
    modalForm.reportValidity();
    return;
  }
  // design mock-up: nothing is sent. the receiving address is awaiting the client's confirmation (갑 확인 ④)
  modalMsg.classList.remove('is-err');
  modalMsg.textContent = L('시안에서는 발송되지 않습니다. 실제 사이트에서는 확인된 접수 이메일로 전달됩니다.', 'This demo does not send requests. The live site will forward requests to the confirmed recipient email address.');
});

/* ---------------------------------------------------------------- media that failed to arrive is requested again (max 3×) */
document.addEventListener('error', (e) => {
  const el = e.target;
  if (!el || !el.dataset || el.tagName !== 'IMG') return;
  const n = +(el.dataset.retry || 0);
  if (n >= 3) return;
  el.dataset.retry = n + 1;
  setTimeout(() => { const src = el.getAttribute('src'); el.removeAttribute('src'); el.setAttribute('src', src); }, 600 * (n + 1));
}, true);

/* ---------------------------------------------------------------- slice zoom (고객 모바일 의견 ⑥, 11/13) : 단면 영상을 누르면 크게 */
const zoom = document.createElement('div');
zoom.className = 'zoom';
zoom.setAttribute('role', 'dialog');
zoom.setAttribute('aria-modal', 'true');
zoom.setAttribute('aria-hidden', 'true');
zoom.innerHTML = `<img alt=""><p></p><button type="button" aria-label="${L('닫기', 'Close')}">×</button>`;
document.body.appendChild(zoom);
let zoomReturn = null;
function showZoom(src, alt, label, from) {
  $('img', zoom).src = src;
  $('img', zoom).alt = alt;
  $('p', zoom).textContent = label;
  zoomReturn = from;
  zoom.classList.add('is-open');
  zoom.setAttribute('aria-hidden', 'false');
  lenis && lenis.stop();
  document.body.classList.add('is-locked');
  requestAnimationFrame(() => $('button', zoom).focus());   // after the dialog has become visible, or the focus call is ignored
}
function openZoom(slice) {
  const img = $('img', slice);
  showZoom(img.currentSrc || img.src, img.alt, ($('span', slice) || {}).textContent || '', slice);
}
function closeZoom() {
  if (!zoom.classList.contains('is-open')) return;
  zoom.classList.remove('is-open');
  zoom.setAttribute('aria-hidden', 'true');
  lenis && lenis.start();
  document.body.classList.remove('is-locked');
  zoomReturn && zoomReturn.focus && zoomReturn.focus();
}
$$('.slice').forEach((s) => {
  const label = ($('span', s) || {}).textContent || L('단면 영상', 'Cross-Sectional Image');
  s.tabIndex = 0;
  s.setAttribute('role', 'button');
  s.setAttribute('aria-label', L(`${label} 크게 보기`, `Enlarge ${label.charAt(0) + label.slice(1).toLowerCase()} Image`));
  s.addEventListener('click', () => openZoom(s));
  s.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openZoom(s); } });
});
zoom.addEventListener('click', closeZoom);

/* result screen pins (고객 12/08): on a phone the measured segments are only a few pixels wide, so pressing a (+) opens
   that part of the result screen enlarged — the coloured segment with its printed value. The crop is cut from the same image. */
const PIN_CROP = { w: 460, h: 400, up: 70 };   // source pixels around the pin; the segment sits above the dot
function pinCrop(key) {
  const [x, y] = PINS[key];
  const sx = clamp(x - PIN_CROP.w / 2, 0, REAL_W - PIN_CROP.w), sy = clamp(y - PIN_CROP.up - PIN_CROP.h / 2, 0, REAL_H - PIN_CROP.h);
  const c = document.createElement('canvas');
  c.width = PIN_CROP.w * 2; c.height = PIN_CROP.h * 2;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(realImg, sx, sy, PIN_CROP.w, PIN_CROP.h, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
pinEls.forEach(({ el, key }) => {
  const hit = $('.pin__in', el), lb = $('.pin__lb', el);
  const name = lb.firstChild.textContent.trim(), value = ($('b:last-child', lb) || {}).textContent || '';
  const open = () => {
    if (!realImg.complete || !realImg.naturalWidth) return;
    showZoom(pinCrop(key), L(`${name} 측정 구간 확대`, `${name} measured segment, enlarged`), `${name} · MEAN SIG ${value}`, hit);
  };
  hit.tabIndex = 0;
  hit.setAttribute('role', 'button');
  hit.setAttribute('aria-label', L(`${name} 크게 보기`, `Enlarge ${name}`));
  hit.addEventListener('click', open);
  hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeZoom(); });

/* ---------------------------------------------------------------- product modules (same behaviour as the product pages)
   They run before the blocks are built so their screen hooks are in place when a block first updates. */
if ($('#dg')) initDiagram();
$$('[role="tablist"]').forEach(initTabs);
$$('.qa').forEach(initQa);
initFlocal();

/* ---------------------------------------------------------------- product blocks (.prod) : sticky sub menu
   Each product block carries its own sub menu, sticky inside the block only (12/01: 상세페이지를 메인에 합류).
   Flat menus: every top item is a section link (a[data-sec]). Grouped menus (NeuFlow): top items are groups (a[data-grp]);
   each group's section links sit in ul.snav__sub[data-grp] and only the current group's list is shown.
   data-sec may list several section ids (space separated) that belong to one item. */
const prodNavs = $$('.prod').map((prod) => {
  const snav = $('.snav', prod), list = $('.snav__list', snav), bar = $('.snav__bar', list);
  const links = $$('a[data-sec]', snav), subs = $$('.snav__sub', snav);
  const topOf = (l) => { const ul = l.closest('.snav__sub'); return ul ? $(`a[data-grp="${ul.dataset.grp}"]`, list) : l; };
  let cur = null;
  const centerIn = (box, el, smooth) => {
    if (box.scrollWidth > box.clientWidth + 2) box.scrollTo({ left: Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2), behavior: smooth && !reduce ? 'smooth' : 'auto' });
  };
  const placeBar = (smooth) => {
    if (!cur) { bar.classList.remove('is-on'); return; }
    const li = topOf(cur).parentElement;
    bar.style.setProperty('--x', `${li.offsetLeft}px`);
    bar.style.setProperty('--w', `${li.offsetWidth}px`);
    bar.classList.add('is-on');
    centerIn(list, li, smooth);
    const sub = cur.closest('.snav__sub');
    if (sub) centerIn(sub, cur.parentElement, smooth);
  };
  const setCurrent = (link) => {
    cur = link;
    const top = cur && topOf(cur);
    links.forEach((l) => { if (l === cur) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
    $$('a[data-grp]', list).forEach((g) => { if (g === top) g.setAttribute('aria-current', 'true'); else g.removeAttribute('aria-current'); });
    if (subs.length) {
      const grp = (top && top.dataset.grp) || subs[0].dataset.grp;   // before the first group: show the first group's items
      subs.forEach((u) => u.classList.toggle('is-on', u.dataset.grp === grp));
    }
    placeBar(true);
  };
  if (subs.length) setCurrent(null);
  if (HX) hxBlock(prod, snav, links, setCurrent);
  else {
    $$('section[data-tone]', prod).forEach((sec) => {
      ScrollTrigger.create({ trigger: sec, start: 'top 100px', end: 'bottom 100px', onToggle: (self) => { if (self.isActive) snav.dataset.tone = sec.dataset.tone; } });
    });
    ScrollTrigger.create({ trigger: prod, start: 'top top', end: 'bottom bottom', onUpdate: (self) => snav.style.setProperty('--p', self.progress.toFixed(4)) });
    links.forEach((l) => l.dataset.sec.split(' ').forEach((id) => {
      const sec = document.getElementById(id);
      if (sec) ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: (self) => { if (self.isActive) setCurrent(l); } });
    }));
    ScrollTrigger.create({ trigger: $('.sh', prod), start: 'top 50%', end: 'bottom 50%', onToggle: (self) => { if (self.isActive) setCurrent(null); } });
  }
  return () => placeBar(false);
});
const placeProdNavs = () => prodNavs.forEach((f) => f());
window.addEventListener('resize', placeProdNavs);

/* ---------------------------------------------------------------- product blocks : horizontal engine (HX)
   The block is 100vh + len tall and its .prod__pin is CSS-sticky, so the page scrolls on normally while the pin stays put.
   y = scroll position inside the block (0..len). Screen i rests at stops[i]; a screen with data-hold stays for holds[i] more
   (its stage is scrubbed over that stretch); between two screens the track moves one screen width.
   After the wheel stops between two screens the page settles on the nearer one in the direction of travel. */
function hxBlock(prod, snav, links, setCurrent) {
  const pin = $('.prod__pin', prod), trackEl = $('.prod__track', prod);
  const screens = $$('.hxs', trackEl);
  const toneOf = (s) => (s.closest('[data-tone]') || s).dataset.tone || 'light';
  const linkOf = (s) => links.find((l) => l.dataset.sec.split(' ').some((id) => {
    const el = document.getElementById(id);
    return el && (el === s || el.contains(s));
  })) || null;
  const B = { prod, screens, stops: [], holds: [], len: 0, top: 0, W: 0, cur: -1, hdOn: false };
  const held = screens.map((s) => hxHold[s.dataset.hold] || null);
  const heldP = screens.map(() => -1);
  const shown = screens.map(() => null);

  /* content taller than the screen is scaled down to fit (short laptop screens) */
  const fit = () => screens.forEach((s) => {
    if (s.hasAttribute('data-nofit')) return;
    const inner = s.firstElementChild;
    inner.style.zoom = inner.style.width = inner.style.marginInline = '';
    const cs = getComputedStyle(s);
    const avail = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const hgt = inner.getBoundingClientRect().height;
    if (hgt <= avail + 1) return;
    /* the layout keeps its own width (so nothing reflows) and the whole screen shrinks as one picture */
    const z = Math.max(0.6, avail / hgt);
    inner.style.zoom = z.toFixed(3);
    inner.style.width = `${(z * 100).toFixed(2)}%`;
    inner.style.marginInline = 'auto';
  });
  B.fit = fit;

  B.measure = () => {
    const U = Math.round(clamp(window.innerHeight * 0.62, 440, 640));
    B.W = root.clientWidth;
    let pos = Math.round(U * 0.3);        // the product's first screen rests a little before the slides start
    screens.forEach((s, i) => {
      B.stops[i] = pos;
      B.holds[i] = held[i] ? Math.round(U * (HX_HOLD[s.dataset.hold] || 1)) : 0;
      pos += B.holds[i] + (i < screens.length - 1 ? U : 0);
    });
    B.len = pos + Math.round(U * 0.4);    // and the last one rests before the page moves on
    prod.style.setProperty('--hx-len', `${B.len}px`);
    fit();
  };

  /* where y sits: screen index i, fraction f of the move toward i + 1 */
  B.locate = (y) => {
    const n = screens.length;
    for (let i = 0; i < n; i++) {
      const rest = B.stops[i] + B.holds[i];
      if (y <= rest || i === n - 1) return { i, f: 0 };
      if (y < B.stops[i + 1]) return { i, f: (y - rest) / (B.stops[i + 1] - rest) };
    }
    return { i: n - 1, f: 0 };
  };

  B.update = () => {
    const sy = window.scrollY, vh = window.innerHeight;
    if (sy < B.top - vh || sy > B.top + B.len + vh) return;
    const y = clamp(sy - B.top, 0, B.len);
    const { i, f } = B.locate(y);
    const x = (i + f) * B.W;
    trackEl.style.transform = `translate3d(${(-x).toFixed(1)}px,0,0)`;
    snav.style.setProperty('--p', (y / B.len).toFixed(4));
    const near = sy > B.top - vh * 0.4;                    // the block has come far enough into view for its first screen
    screens.forEach((s, k) => {
      const left = k * B.W - x;
      if (!s._hxOn && near && left < B.W * 0.8) {
        s._hxOn = true;
        $$('.js-lines', s).forEach((h) => gsap.to($$('.ln > span', h), { yPercent: 0, duration: 1.15, ease: 'expo.out', stagger: 0.09 }));
        const rv = $$('[data-reveal]', s), sl = $$('[data-slide="right"]', s);
        if (rv.length) gsap.to(rv, { autoAlpha: 1, y: 0, duration: 0.95, ease: 'power3.out', stagger: 0.08, overwrite: true });
        if (sl.length) gsap.to(sl, { x: 0, autoAlpha: 1, duration: 1.2, ease: 'expo.out', delay: 0.15 });
        (hxHooks.get(s) || { enter: [] }).enter.forEach((fn) => fn());
      }
      const on = left > -B.W && left < B.W;
      if (on !== shown[k]) { shown[k] = on; (hxHooks.get(s) || { show: [] }).show.forEach((fn) => fn(on)); }
      if (held[k]) {
        const p = clamp((y - B.stops[k]) / B.holds[k], 0, 1);
        if (p !== heldP[k]) { heldP[k] = p; held[k](p); }
      }
    });
    const cur = Math.round(i + f);
    if (cur !== B.cur) {
      B.cur = cur;
      snav.dataset.tone = toneOf(screens[cur]);
      setCurrent(linkOf(screens[cur]));
      if (B.hdOn) hd.dataset.tone = toneOf(screens[cur]);
    }
  };

  ScrollTrigger.create({
    trigger: prod, start: 'top 34px', end: 'bottom 34px',
    onToggle: (self) => { B.hdOn = self.isActive; if (self.isActive && B.cur >= 0) hd.dataset.tone = toneOf(screens[B.cur]); },
  });
  ScrollTrigger.create({
    trigger: prod, start: 'top bottom', end: 'bottom top',
    onUpdate: B.update,
    onRefresh: () => { B.top = Math.round(prod.getBoundingClientRect().top + window.scrollY); B.update(); },
  });
  /* keyboard: focus moving into another screen brings that screen in */
  trackEl.addEventListener('focusin', (e) => {
    const s = e.target.closest('.hxs'), k = screens.indexOf(s);
    if (k < 0 || k === B.cur || !e.target.matches(':focus-visible')) return;
    pin.scrollLeft = 0;
    scrollToY(B.top + B.stops[k]);
  });
  B.measure();
  hxBlocks.push(B);
}
if (HX) {
  hxY = (el, holdP) => {
    for (const B of hxBlocks) {
      const k = B.screens.indexOf(el.matches('.hxs') ? el : el.closest('.hxs'));
      if (k >= 0) return B.top + B.stops[k] + B.holds[k] * (holdP || 0);
    }
    return 0;
  };
  const setW = () => root.style.setProperty('--hx-w', `${root.clientWidth}px`);
  setW();
  ScrollTrigger.addEventListener('refreshInit', () => { setW(); hxBlocks.forEach((B) => B.measure()); });

  /* settle on a whole screen once the scrolling stops between two */
  let snapT = 0, dir = 1, lastSy = window.scrollY;
  const snap = () => {
    const sy = lenis ? lenis.targetScroll : window.scrollY;
    for (const B of hxBlocks) {
      const y = sy - B.top;
      if (y <= 0 || y >= B.len) continue;
      const { i, f } = B.locate(y);
      if (f < 0.004 || f > 0.996) return;
      const from = B.top + B.stops[i] + B.holds[i], to = B.top + B.stops[i + 1];
      const goal = dir > 0 ? (f > 0.1 ? to : from) : (f < 0.9 ? from : to);
      if (lenis) lenis.scrollTo(goal, { duration: 0.75, easing: (t) => 1 - Math.pow(1 - t, 3) });
      else window.scrollTo({ top: goal, behavior: 'smooth' });
      return;
    }
  };
  const arm = (ms) => { clearTimeout(snapT); snapT = setTimeout(snap, ms); };
  window.addEventListener('wheel', (e) => { if (e.deltaY) dir = e.deltaY > 0 ? 1 : -1; arm(170); }, { passive: true });
  window.addEventListener('scroll', () => {
    const sy = window.scrollY;
    if (!lenis && sy !== lastSy) dir = sy > lastSy ? 1 : -1;
    lastSy = sy;
    if (lenis && Math.abs(lenis.targetScroll - sy) > 1) return;   // still gliding to where the wheel left it: the wheel timer decides
    arm(260);
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) dir = 1;
    if (['ArrowUp', 'PageUp'].includes(e.key)) dir = -1;
  });
  /* a link from another page to a screen inside a block (index.html#nf-steps) */
  window.addEventListener('load', () => {
    const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (t && inHx(t)) requestAnimationFrame(() => { const s = t.matches('.hxs') ? t : t.closest('.hxs') || $('.hxs', t); window.scrollTo(0, hxY(s, 0)); });
  });
}

function initDiagram() {
  /* --- flow arrows -> wall shear stress -> SIG, drawn as the diagram scrolls through --- */
  const legend = $$('#dgLegend li');
  const setStage = (st) => legend.forEach((li) => li.classList.toggle('is-on', +li.dataset.st <= st));
  if (reduce) setStage(3);
  else {
    const dg = $('#dg'), hx = inHx(dg);
    const stageAt = (p) => setStage(p > 0.66 ? 3 : p > 0.35 ? 2 : p > 0.02 ? 1 : 0);
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      paused: hx,
      scrollTrigger: hx ? undefined : { trigger: '#dg', start: 'top 82%', end: 'top 26%', scrub: 0.6, onUpdate: (self) => stageAt(self.progress) },
    });
    if (hx) onHx(dg, 'enter', () => gsap.to(tl, { progress: 1, duration: 3.2, ease: 'power1.inOut', delay: 0.3, onUpdate: () => stageAt(tl.progress()) }));
    tl.fromTo('.dg-s1 .dg-line', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.16, stagger: 0.02 }, 0)
      .fromTo('.dg-s1 .dg-head', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.04, stagger: 0.02 }, 0.12)
      .fromTo('.dg-env, .dg-s1 text', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.06 }, 0.28)
      .fromTo('.dg-wss .dg-line', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.1, stagger: 0.015 }, 0.37)
      .fromTo('.dg-s2 .dg-lead, .dg-s2 text', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.06 }, 0.5)
      .fromTo('.dg-strip', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.08 }, 0.67)
      .fromTo('.dg-s3 > :not(.dg-strip)', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.07, stagger: 0.03 }, 0.74)
      .fromTo('.dg-sec-l, .dg-secring', { autoAlpha: 0.15 }, { autoAlpha: 1, duration: 0.2 }, 0.05)
      .set({}, {}, 1);
  }
}

/* ============================================================ tabs (사용자별 혜택) : arrow keys, the active panel fades in */
function initTabs(list) {
  const tabs = $$('[role="tab"]', list);
  const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  const ink = $('.utabs__ink', list);
  const placeInk = () => {
    const t = tabs.find((x) => x.getAttribute('aria-selected') === 'true');
    if (!ink || !t) return;
    ink.style.setProperty('--x', `${t.offsetLeft}px`);
    ink.style.setProperty('--w', `${t.offsetWidth}px`);
  };
  const select = (i, focus) => {
    tabs.forEach((t, k) => {
      const on = k === i;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels[k].hidden = !on;
    });
    placeInk();
    if (focus) tabs[i].focus();
    if (!reduce) gsap.fromTo($$('.utab__fx', panels[i]), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07, overwrite: true });
    if (inHx(list)) hxBlocks.forEach((B) => B.fit()); else ScrollTrigger.refresh();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(i));
    t.addEventListener('keydown', (e) => {
      const k = tabs.indexOf(t);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); select((k + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length, true); }
      if (e.key === 'Home') { e.preventDefault(); select(0, true); }
      if (e.key === 'End') { e.preventDefault(); select(tabs.length - 1, true); }
    });
  });
  placeInk();
  window.addEventListener('resize', placeInk);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeInk);
}

/* ============================================================ FAQ : native <details>, opened / closed with a height tween */
function initQa(box) {
  $$('details', box).forEach((d) => {
    const sum = $('summary', d), body = $('.qa__a', d);
    sum.addEventListener('click', (e) => {
      if (reduce || !body) return;
      e.preventDefault();
      if (d.open) {
        gsap.to(body, { height: 0, autoAlpha: 0, duration: 0.4, ease: 'power2.inOut', onComplete: () => { d.open = false; gsap.set(body, { clearProps: 'height,opacity,visibility' }); ScrollTrigger.refresh(); } });
      } else {
        d.open = true;
        gsap.fromTo(body, { height: 0, autoAlpha: 0 }, { height: 'auto', autoAlpha: 1, duration: 0.5, ease: 'power3.out', onComplete: () => { gsap.set(body, { clearProps: 'height,opacity,visibility' }); ScrollTrigger.refresh(); } });
      }
    });
  });
}

/* ============================================================ FLOCAL */
function initFlocal() {
  /* --- hero : particles stream to the right along a vessel-shaped band (centre faster than the walls).
         Reduced motion: one still frame. Paused while the hero is off screen or the tab is hidden. --- */
  const cv = $('#fhFlow'), stage = $('.sh--flo');
  if (cv && cv.getContext) {
    const ctx = cv.getContext('2d');
    const COLORS = ['#2f6dff', '#2f6dff', '#19c8f0', '#19c8f0', '#4fa3ff', '#7df5e0', '#ff8a3d'];
    let W = 0, H = 0, dpr = 1, parts = [], run = false, raf = 0, last = 0, t0 = performance.now();
    // the band: a gently curving vessel, narrower in the middle, wider toward the right edge
    const midY = (x, t) => H * 0.6 + H * 0.07 * Math.sin((x / W) * Math.PI * 1.25 - 0.6 + t * 0.0002);
    const half = (x) => Math.min(H, W * 0.9) * (0.15 - 0.06 * Math.exp(-((((x / W) - 0.5) / 0.2) ** 2)) + 0.05 * Math.max(0, (x / W) - 0.6));
    const spawn = (p, anyX) => {
      p.u = (Math.random() * 2 - 1) * 0.97;
      p.x = anyX ? Math.random() * W * 1.1 - W * 0.05 : -Math.random() * W * 0.15;
      p.v = (0.085 + Math.random() * 0.04) * Math.max(W, 900) / 1000 * (1 - 0.7 * p.u * p.u);   // px per ms; parabolic profile (centre fastest)
      p.c = COLORS[(Math.random() * COLORS.length) | 0];
      if (p.c === '#ff8a3d' && Math.abs(p.u) > 0.4) p.c = '#19c8f0';             // warm streaks stay near the centre line
      p.w = 0.7 + Math.random() * 1.4;
      p.a = 0.3 + Math.random() * 0.6;
      p.l = (24 + Math.random() * 70) * (1 - 0.5 * p.u * p.u);
      return p;
    };
    const band = (t) => {                                                       // soft glow inside the vessel walls
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(47,109,255,0)');
      g.addColorStop(0.35, 'rgba(47,109,255,.07)');
      g.addColorStop(1, 'rgba(25,200,240,.12)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, midY(x, t) - half(x));
      for (let x = W; x >= 0; x -= 24) ctx.lineTo(x, midY(x, t) + half(x));
      ctx.closePath();
      ctx.fill();
    };
    const size = () => {
      const r = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(clamp(W * Math.min(H, W) / 1700, 220, 900));
      parts = Array.from({ length: n }, () => spawn({}, true));
    };
    const draw = (dt, t) => {
      ctx.clearRect(0, 0, W, H);
      band(t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const p of parts) {
        p.x += p.v * dt;
        if (p.x - p.l > W) spawn(p, false);
        const y = midY(p.x, t) + p.u * half(p.x);
        const yb = midY(p.x - p.l, t) + p.u * half(p.x - p.l);
        const fade = clamp((p.x / W - 0.02) / 0.3, 0, 1);                     // streams appear from the left, fully lit past ~30%
        if (fade <= 0) continue;
        ctx.globalAlpha = p.a * fade;
        ctx.strokeStyle = p.c;
        ctx.lineWidth = p.w;
        ctx.beginPath(); ctx.moveTo(p.x - p.l, yb); ctx.lineTo(p.x, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };
    const loop = (now) => {
      if (!run) return;
      const dt = Math.min(48, now - last); last = now;
      draw(dt, now - t0);
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (run || reduce) return; run = true; last = performance.now(); raf = requestAnimationFrame(loop); };
    const stop = () => { run = false; cancelAnimationFrame(raf); };
    size();
    if (reduce) draw(0, 0);
    else {
      gsap.fromTo(cv, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.8, ease: 'power2.out', delay: 0.2 });
      start();
      let inView = true;
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((ents) => { ents.forEach((e) => { inView = e.isIntersecting; if (inView && !document.hidden) start(); else stop(); }); }, { threshold: 0.02 }).observe(stage);
      }
      document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (inView) start(); });
    }
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); if (reduce) draw(0, 0); }, 150); });
  }

  /* --- 사용 과정 : the line through the five steps draws in --- */
  if (!reduce) {
    const line = $('.fpr__line i');
    if (line && inHx(line)) { gsap.set(line, { scaleX: 0 }); onHx(line, 'enter', () => gsap.to(line, { scaleX: 1, duration: 1.8, ease: 'power2.inOut', delay: 0.3 })); }
    else if (line) gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.fpr__list', start: 'top 80%', end: 'bottom 60%', scrub: 0.6 } });
  }

  /* --- certification : the check draws itself --- */
  const fce = $('.fce__card');
  if (!reduce && fce && inHx(fce)) {
    gsap.set('.fce__c, .fce__v', { strokeDashoffset: 1 });
    onHx(fce, 'enter', () => {
      gsap.to('.fce__c', { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', delay: 0.3 });
      gsap.to('.fce__v', { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out', delay: 0.85 });
    });
  } else if (!reduce && fce) {
    gsap.fromTo('.fce__c', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut', scrollTrigger: { trigger: '.fce__card', start: 'top 85%', once: true } });
    gsap.fromTo('.fce__v', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out', delay: 0.55, scrollTrigger: { trigger: '.fce__card', start: 'top 85%', once: true } });
  }
}

/* ---------------------------------------------------------------- settle */
const settle = () => { fitWordmark(); measureHero(); renderHero(heroP); ScrollTrigger.sort(); ScrollTrigger.refresh(); syncCarousel(); placeProdNavs(); };   // sort: triggers below the pinned evidence block are measured after its spacer
if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
window.addEventListener('load', settle);
