(function(){
'use strict';

/* ============================================================
   RAIN — shared runtime
   ============================================================ */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const htmlEl = document.documentElement;
if (reduce) htmlEl.classList.add('reduce');

const store = {
  get(k){ try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v){ try { sessionStorage.setItem(k, v); } catch (e) {} }
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const clock = t => { const m = Math.floor(t / 60), s = t - m * 60; return pad2(m) + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
const dstr = d => d.replace(/-/g, '.');

const cfg = window.RAIN_CONFIG || {};
const posts = (window.RAIN_POSTS || []).slice().sort((a, b) => b.date.localeCompare(a.date));
const TRACK = {
  tech:  { name:'技术', code:'TECH',  cls:'tech',  acc:'var(--cyan)'  },
  essay: { name:'随笔', code:'ESSAY', cls:'essay', acc:'var(--amber)' }
};

/* ============================================================
   1. ATMOSPHERE — background canvas (stars / rain / pixel snow)
   ============================================================ */
function initFx(){
  const c = document.createElement('canvas');
  c.id = 'bgFx'; c.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(c, document.body.firstChild);

  const grid = document.createElement('div'); grid.className = 'bg-grid'; grid.setAttribute('aria-hidden', 'true');
  const vig  = document.createElement('div'); vig.className  = 'vignette'; vig.setAttribute('aria-hidden', 'true');
  const scan = document.createElement('div'); scan.className = 'scanlines'; scan.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(grid, c.nextSibling);
  document.body.append(vig, scan);

  const ctx = c.getContext('2d');
  let W = 0, H = 0, stars = [], drops = [], flakes = [];
  const build = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const nStar = Math.min(90, Math.round(W * H / 24000));
    stars = [];
    for (let i = 0; i < nStar; i++) stars.push({
      x: Math.random() * W, y: Math.random() * H * 0.9,
      r: 0.4 + Math.random() * 1.1, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 1.3
    });
    drops = [];
    for (let i = 0; i < 22; i++) drops.push(newDrop(true));
    flakes = [];
    for (let i = 0; i < 16; i++) flakes.push(newFlake(true));
  };
  const newDrop = init => ({
    x: Math.random() * (W + 200), y: init ? Math.random() * H : -40 - Math.random() * 160,
    len: 14 + Math.random() * 26, sp: 160 + Math.random() * 220, a: 0.05 + Math.random() * 0.12, w: Math.random() < 0.3 ? 2 : 1
  });
  const newFlake = init => ({
    x: Math.random() * W, y: init ? Math.random() * H : -10,
    s: Math.random() < 0.35 ? 4 : 2, sp: 14 + Math.random() * 26, ph: Math.random() * 6.28, a: 0.18 + Math.random() * 0.35
  });

  const drawStars = t => {
    for (const d of stars) {
      const a = 0.16 + 0.5 * (0.5 + 0.5 * Math.sin(t / 1500 * d.sp + d.ph));
      ctx.fillStyle = 'rgba(214,238,255,' + a.toFixed(3) + ')';
      ctx.fillRect(Math.round(d.x), Math.round(d.y), Math.ceil(d.r), Math.ceil(d.r));
    }
  };

  build();
  let last = 0, running = true;
  const frame = ts => {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    ctx.clearRect(0, 0, W, H);
    drawStars(ts);
    if (reduce) return;

    // rain streaks
    ctx.lineCap = 'butt';
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.x -= d.sp * 0.14 * dt; d.y += d.sp * dt;
      if (d.y - d.len > H || d.x < -60) { drops[i] = newDrop(false); continue; }
      ctx.strokeStyle = 'rgba(126,233,255,' + d.a.toFixed(3) + ')';
      ctx.lineWidth = d.w;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * 0.14, d.y - d.len); ctx.stroke();
    }
    // pixel snow
    for (const f of flakes) {
      f.y += f.sp * dt; f.x += Math.sin(ts / 2400 + f.ph) * 0.22;
      if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(198,240,255,' + f.a.toFixed(3) + ')';
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
    }
  };
  addEventListener('resize', build, { passive: true });
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { last = 0; requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);
}

/* ============================================================
   2. SHELL — nav + footer
   ============================================================ */
function renderShell(){
  const page = document.body.dataset.page || '';
  const navMount = $('#nav-root'), footMount = $('#foot-root');

  if (navMount) {
    navMount.innerHTML =
      '<nav class="nav" id="siteNav" aria-label="主导航">' +
        '<a class="brand" href="index.html">' +
          '<span class="brand-mark"></span><span class="brand-word">RAIN</span>' +
          '<span class="brand-slash">//</span><span class="brand-sub">西西弗斯</span>' +
        '</a>' +
        '<div class="nav-links">' +
          '<a href="index.html" class="' + (page === 'home' ? 'on' : '') + '">首页<span class="en">HOME</span></a>' +
          '<a href="posts.html" class="' + (page === 'posts' || page === 'post' ? 'on' : '') + '">文章<span class="en">ARCHIVE</span></a>' +
          '<a href="about.html" class="' + (page === 'about' ? 'on' : '') + '">关于<span class="en">ABOUT</span></a>' +
        '</div>' +
        '<div class="nav-sys"><i></i><span>SYS.ONLINE</span></div>' +
      '</nav>';
  }

  if (footMount) {
    const replay = page === 'home' ? '<button type="button" id="replayIntro">▶ 重播开场</button>' : '';
    footMount.innerHTML =
      '<footer class="foot">' +
        '<div class="foot-in">' +
          '<div class="foot-brand">' +
            '<div class="foot-logo">RAIN<span>_</span></div>' +
            '<p class="foot-sub">永无止境的飞升之旅。<br>推石上山，其乐无穷。</p>' +
          '</div>' +
          '<div class="foot-col"><h4>NAVIGATE</h4>' +
            '<a href="index.html">首页</a><a href="posts.html">全部文章</a><a href="about.html">关于</a>' +
          '</div>' +
          '<div class="foot-col"><h4>TRACKS</h4>' +
            '<a href="posts.html?t=tech">技术线 · TECH</a><a href="posts.html?t=essay">随笔线 · ESSAY</a>' +
          '</div>' +
          '<div class="foot-col"><h4>ACTIONS</h4>' + replay +
            '<button type="button" id="toTop">回到顶部 ↑</button>' +
          '</div>' +
        '</div>' +
        '<div class="foot-bottom">' +
          '<span>© ' + (cfg.since || 2026) + ' ' + esc(cfg.author || '西西弗斯') + ' · RAIN</span>' +
          '<span>HAND-BUILT WITH HTML / CSS / JS · GITHUB PAGES</span>' +
          '<span class="foot-code">VER.1.0</span>' +
        '</div>' +
      '</footer>';
  }

  const nav = $('#siteNav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', scrollY > 24);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  const top = $('#toTop');
  if (top) top.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
}

/* ============================================================
   3. GLITCH PAGE TRANSITION
   ============================================================ */
let leaving = false;
function labelFor(href){
  if (/^post\.html/i.test(href))  return 'POST';
  if (/^posts\.html/i.test(href)) return 'ARCHIVE';
  if (/^about\.html/i.test(href)) return 'ABOUT';
  if (/^index\.html/i.test(href) || href === './' || href === '/') return 'HOME';
  return 'TRANSFER';
}
function glitchLeave(href){
  if (leaving) return;
  leaving = true;
  const g = $('#glitch');
  if (reduce || !g) { location.href = href; return; }
  const dest = g.querySelector('.g-dest');
  if (dest) dest.textContent = 'TRANSFER → ' + labelFor(href.replace(/^\?.*/, ''));
  g.classList.remove('run');
  void g.offsetWidth;
  g.classList.add('run');
  setTimeout(() => { location.href = href; }, 580);
}
function initGlitch(){
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-no-trans')) return;
    const raw = a.getAttribute('href');
    if (!raw || raw.charAt(0) === '#' || /^(https?:|mailto:|tel:|javascript:)/i.test(raw)) return;
    if (a.hostname && a.hostname !== location.hostname) return;
    e.preventDefault();
    glitchLeave(raw);
  });

  addEventListener('pageshow', e => {
    leaving = false;
    const g = $('#glitch'); if (g) g.classList.remove('run');
    if (e.persisted) htmlEl.classList.remove('enter');
  });

  if (htmlEl.classList.contains('enter')) {
    setTimeout(() => htmlEl.classList.remove('enter'), reduce ? 0 : 1150);
  }
}

/* ============================================================
   4. REVEAL / SCRAMBLE
   ============================================================ */
let revealObserver = null;
function initReveal(root){
  const els = $$('.reveal, .reveal-x', root || document).filter(el => !el.classList.contains('in'));
  if (!els.length) return;
  if (reduce || !('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('in')); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
  }
  els.forEach(el => revealObserver.observe(el));
}

const GLYPHS = '01<>/[]{}=+*#&%$_';
function scramble(el, text, dur){
  if (!el) return;
  if (reduce) { el.textContent = text; return; }
  dur = dur || 900;
  const chars = Array.from(text);
  let start = null;
  cancelAnimationFrame(el.__scr || 0);
  const tick = ts => {
    if (start === null) start = ts;
    const p = Math.min(1, (ts - start) / dur);
    const head = Math.floor(p * chars.length);
    let out = '';
    for (let i = 0; i < chars.length; i++) {
      if (i < head || /\s/.test(chars[i])) out += chars[i];
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (p < 1) el.__scr = requestAnimationFrame(tick);
    else el.textContent = text;
  };
  el.__scr = requestAnimationFrame(tick);
}
function initScramble(){
  const el = $('[data-scramble]');
  if (el) scramble(el, el.dataset.scramble, 1100);
}

/* ============================================================
   5. HOME
   ============================================================ */
function miniRow(p, i){
  return '<a class="post-mini reveal-x" style="--d:' + (i * 90 + 60) + 'ms" href="post.html?p=' + encodeURIComponent(p.slug) + '">' +
    '<span class="d">' + p.date.slice(5).replace('-', '.') + '</span>' +
    '<span class="tt">' + esc(p.title) + '</span>' +
    '<span class="go">→</span></a>';
}
function initHome(){
  const tech = $('#homeTech');
  if (tech) {
    const list = posts.filter(p => p.track === 'tech').slice(0, 2);
    tech.innerHTML = list.map(miniRow).join('') || '<div class="post-mini"><span class="d">--</span><span class="tt" style="color:var(--ink-faint)">技术线暂时空着</span><span class="go">·</span></div>';
    const cnt = $('#cntTech'); if (cnt) cnt.textContent = 'TOTAL ' + pad2(posts.filter(p => p.track === 'tech').length) + ' 篇';
  }
  const essay = $('#homeEssay');
  if (essay) {
    const list = posts.filter(p => p.track === 'essay').slice(0, 2);
    essay.innerHTML = list.map(miniRow).join('') || '<div class="post-mini"><span class="d">--</span><span class="tt" style="color:var(--ink-faint)">随笔线暂时空着</span><span class="go">·</span></div>';
    const cnt = $('#cntEssay'); if (cnt) cnt.textContent = 'TOTAL ' + pad2(posts.filter(p => p.track === 'essay').length) + ' 篇';
  }

  // pointer parallax on hero art
  const hero = $('.hero'), frame = $('.art-frame');
  if (hero && frame && !reduce && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    hero.addEventListener('pointermove', e => {
      const r = frame.getBoundingClientRect();
      const px = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 1.3)));
      const py = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 1.3)));
      frame.style.setProperty('--ry', (py * -7).toFixed(2) + 'deg');
      frame.style.setProperty('--rx', (px * 9).toFixed(2) + 'deg');
    });
    hero.addEventListener('pointerleave', () => {
      frame.style.setProperty('--rx', '0deg'); frame.style.setProperty('--ry', '0deg');
    });
  }
}

/* ============================================================
   6. INTRO — 逐光小鹿开场
   ============================================================ */
function initIntro(){
  const intro = $('#intro');
  if (!intro) return;
  const DI = window.DeerIntro;
  const boot = () => { initReveal(); initScramble(); };

  if (reduce || !DI) {
    intro.classList.add('gone');
    htmlEl.classList.remove('intro-pending', 'enter');
    setTimeout(boot, 60);
    return;
  }

  const chNo = $('#introChNo'), chName = $('#introChName'), tc = $('#introTc');
  const chapters = [
    { t0: 0,    no: '01', name: '踏雪疾行' },
    { t0: 4.27, no: '02', name: '蓄力腾跃' },
    { t0: 6.62, no: '03', name: '落地观星' }
  ];
  const FADE_AT = 9.35, DEEP_AT = 7.35, LEAVE_MS = 1400;
  let active = false, isLeaving = false, booted = false;

  DI.onTime(t => {
    let c = chapters[0];
    for (const x of chapters) if (t >= x.t0) c = x;
    if (chNo) chNo.textContent = c.no;
    if (chName) chName.textContent = c.name;
    if (tc) tc.textContent = clock(Math.max(0, t));
    if (t >= DEEP_AT) intro.classList.add('deep');
    if (t >= FADE_AT) leave();
  });
  DI.onDone(() => leave());

  function leave(){
    if (!active || isLeaving) return;
    isLeaving = true;
    DI.stop();
    intro.classList.add('leaving');
    setTimeout(() => {
      intro.classList.remove('leaving', 'deep');
      intro.classList.add('gone');
      htmlEl.classList.remove('intro-pending');
      active = false; isLeaving = false;
      store.set('rain_intro_seen', '1');
      if (!booted) { booted = true; boot(); }
      else initReveal();
    }, LEAVE_MS);
  }
  function start(){
    active = true; isLeaving = false;
    intro.classList.remove('gone', 'leaving', 'deep');
    htmlEl.classList.add('intro-pending');
    window.scrollTo(0, 0);
    if (chNo) chNo.textContent = '01';
    if (chName) chName.textContent = '踏雪疾行';
    if (tc) tc.textContent = '00:00.0';
    DI.start();
  }
  function skip(){
    if (!active || isLeaving) return;
    leave();
  }

  intro.addEventListener('click', skip);
  addEventListener('keydown', e => {
    if (!active || isLeaving) return;
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); skip(); }
  });

  const replay = $('#replayIntro');
  if (replay) replay.addEventListener('click', e => { e.preventDefault(); start(); });

  const seen = store.get('rain_intro_seen') === '1';
  const forced = /[?&]intro=1/.test(location.search);
  if (!seen || forced) {
    start();
  } else {
    intro.classList.add('gone');
    htmlEl.classList.remove('intro-pending');
    setTimeout(boot, 380);
  }
}

/* ============================================================
   7. ARCHIVE
   ============================================================ */
function flicker(el, fn, ms){
  if (reduce) { fn(); return; }
  el.style.transition = 'opacity .1s steps(2), transform .12s steps(2)';
  el.style.opacity = '0'; el.style.transform = 'translateY(8px)';
  setTimeout(() => {
    fn();
    el.style.transition = 'opacity .32s steps(4), transform .36s steps(5)';
    el.style.opacity = '1'; el.style.transform = 'none';
  }, ms == null ? 130 : ms);
}
function initArchive(){
  const listEl = $('#archiveList');
  if (!listEl) return;
  const state = { track: 'all', q: '' };
  const params = new URLSearchParams(location.search);
  const t0 = params.get('t');
  if (t0 === 'tech' || t0 === 'essay') state.track = t0;

  const btns = $$('.filter');
  const input = $('#searchInput');
  const countEl = $('#arcCount'), totalEl = $('#arcTotal');
  const total = $('#arcTotal');
  if (total) total.textContent = pad2(posts.length);

  function render(){
    btns.forEach(b => b.classList.toggle('on', b.dataset.track === state.track));
    const q = state.q.trim().toLowerCase();
    const rows = posts.filter(p =>
      (state.track === 'all' || p.track === state.track) &&
      (!q || (p.title + ' ' + p.tags.join(' ') + ' ' + p.excerpt).toLowerCase().includes(q))
    );
    if (countEl) countEl.textContent = pad2(rows.length);

    if (!rows.length) {
      listEl.innerHTML = '<div class="empty reveal"><b>// 404</b>没有找到对应的文章' + (q ? '：' + esc(state.q) : '') + '</div>';
      initReveal(listEl);
      return;
    }
    listEl.innerHTML = rows.map((p, i) => {
      const tr = TRACK[p.track];
      return '<a class="post-row ' + tr.cls + ' reveal" style="--d:' + (i * 65) + 'ms" href="post.html?p=' + encodeURIComponent(p.slug) + '">' +
        '<span class="idx">' + pad2(i + 1) + ' /</span>' +
        '<span class="date">' + dstr(p.date) + '</span>' +
        '<span class="body">' +
          '<span class="title">' + esc(p.title) + '<span class="badge">' + tr.name + ' · ' + tr.code + '</span></span>' +
          '<span class="ex">' + esc(p.excerpt) + '</span>' +
        '</span>' +
        '<span class="go">→</span>' +
      '</a>';
    }).join('');
    initReveal(listEl);
  }

  btns.forEach(b => b.addEventListener('click', () => {
    if (state.track === b.dataset.track) return;
    state.track = b.dataset.track;
    try {
      history.replaceState(null, '', state.track === 'all' ? 'posts.html' : 'posts.html?t=' + state.track);
    } catch (e) {}
    flicker(listEl, render);
  }));
  if (input) input.addEventListener('input', () => {
    state.q = input.value;
    flicker(listEl, render, 0);
  });

  render();
}

/* ============================================================
   8. POST
   ============================================================ */
function copyText(txt){
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  };
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(txt).then(() => true, fallback);
  }
  return Promise.resolve(fallback());
}
function initPost(){
  const article = $('#postArticle');
  if (!article) return;
  const params = new URLSearchParams(location.search);
  const slug = params.get('p');
  const idx = posts.findIndex(p => p.slug === slug);

  if (idx < 0) {
    document.title = '未找到 · RAIN';
    const head = $('#postHead');
    if (head) head.innerHTML =
      '<a class="crumb" href="posts.html"><span>←</span> 返回文章 <b>ARCHIVE</b></a>' +
      '<h1 class="page-title cn" style="font-size:clamp(34px,6vw,60px)">这篇还没有写</h1>' +
      '<p class="page-desc">找不到' + (slug ? '「' + esc(slug) + '」' : '这篇文章') + '。石头滚下去了，换一篇看看。</p>';
    const body = $('#postBody');
    if (body) body.innerHTML = '<p><a href="posts.html">← 去文章列表</a></p>';
    const toc = $('#toc'); if (toc) toc.parentElement.style.display = 'none';
    const pn = $('#postNav'); if (pn) pn.innerHTML = '';
    return;
  }

  const p = posts[idx], tr = TRACK[p.track];
  document.title = p.title + ' · RAIN';
  const desc = $('meta[name="description"]'); if (desc) desc.setAttribute('content', p.excerpt);
  article.style.setProperty('--acc', tr.acc);

  const head = $('#postHead');
  if (head) head.innerHTML =
    '<a class="crumb" href="posts.html"><span>←</span> 返回文章 <b>ARCHIVE</b></a>' +
    '<div class="post-meta">' +
      '<span class="badge" style="--acc:' + tr.acc + '">' + tr.name + ' · ' + tr.code + '</span>' +
      '<span class="dot"></span><span>' + dstr(p.date) + '</span>' +
      '<span class="dot"></span><span>约 ' + p.minutes + ' 分钟</span>' +
      '<span class="dot"></span><span>BY ' + esc(cfg.author || '西西弗斯') + '</span>' +
    '</div>' +
    '<h1 class="post-title"><span class="glitch" data-text="' + esc(p.title) + '">' + esc(p.title) + '</span></h1>' +
    '<div class="post-tags">' + p.tags.map(t => '<span class="tag"># ' + esc(t) + '</span>').join('') + '</div>';

  const body = $('#postBody');
  if (body) {
    body.innerHTML = p.html;

    $$('table', body).forEach(t => {
      const w = document.createElement('div'); w.className = 'table-wrap';
      t.parentNode.insertBefore(w, t); w.appendChild(t);
    });

    $$('pre', body).forEach(pre => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'copy-btn'; b.textContent = 'COPY';
      b.addEventListener('click', () => {
        const code = pre.querySelector('code');
        copyText(code ? code.innerText : pre.innerText).then(ok => {
          b.textContent = ok ? 'COPIED' : 'FAILED';
          b.classList.add('ok');
          setTimeout(() => { b.textContent = 'COPY'; b.classList.remove('ok'); }, 1600);
        });
      });
      pre.appendChild(b);
    });

    // TOC + scroll spy
    const heads = $$('h2, h3', body);
    const toc = $('#toc'), links = [];
    if (toc && heads.length) {
      heads.forEach((h, i) => {
        const id = 'sec-' + (i + 1);
        h.id = id;
        const a = document.createElement('a');
        a.href = '#' + id; a.textContent = h.textContent;
        if (h.tagName === 'H3') a.className = 'lv3';
        toc.appendChild(a); links.push(a);
      });
      const spy = () => {
        let cur = 0;
        heads.forEach((h, i) => { if (h.getBoundingClientRect().top <= 140) cur = i; });
        links.forEach((a, i) => a.classList.toggle('on', i === cur));
      };
      addEventListener('scroll', spy, { passive: true });
      setTimeout(spy, 80);
    } else if (toc) {
      toc.parentElement.style.display = 'none';
    }
  }

  // prev / next
  const pn = $('#postNav');
  if (pn) {
    const newer = posts[idx - 1], older = posts[idx + 1];
    pn.innerHTML =
      (newer
        ? '<a class="pn prev" href="post.html?p=' + encodeURIComponent(newer.slug) + '"><small>← 上一篇</small><span>' + esc(newer.title) + '</span></a>'
        : '<div class="pn prev disabled"><small>← 上一篇</small><span>已经是第一篇</span></div>') +
      (older
        ? '<a class="pn next" href="post.html?p=' + encodeURIComponent(older.slug) + '"><small>下一篇 →</small><span>' + esc(older.title) + '</span></a>'
        : '<div class="pn next disabled"><small>下一篇 →</small><span>已经到底了</span></div>');
  }

  // reading progress
  const bar = $('#progress');
  if (bar) {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, scrollY / max * 100)) : 0;
      bar.style.width = pct.toFixed(2) + '%';
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    onScroll();
  }

  // comments (giscus) — only when configured in js/posts.js
  const cbox = $('#comments');
  if (cbox && cfg.giscus && cfg.giscus.repo && cfg.giscus.repoId) {
    cbox.hidden = false;
    const s = document.createElement('script');
    s.src = 'https://giscus.app/client.js'; s.async = true; s.crossOrigin = 'anonymous';
    const map = {
      'data-repo': cfg.giscus.repo,
      'data-repo-id': cfg.giscus.repoId,
      'data-category': cfg.giscus.category || 'Announcements',
      'data-category-id': cfg.giscus.categoryId || '',
      'data-mapping': 'pathname',
      'data-strict': '0',
      'data-reactions-enabled': '1',
      'data-emit-metadata': '0',
      'data-input-position': 'top',
      'data-theme': 'transparent_dark',
      'data-lang': 'zh-CN',
      'data-loading': 'lazy'
    };
    Object.keys(map).forEach(k => s.setAttribute(k, map[k]));
    cbox.appendChild(s);
  }
}

/* ============================================================
   9. ABOUT
   ============================================================ */
function initAbout(){
  const map = {
    posts: posts.length,
    tech: posts.filter(p => p.track === 'tech').length,
    essay: posts.filter(p => p.track === 'essay').length
  };
  $$('[data-count]').forEach(el => {
    const k = el.dataset.count;
    if (k in map) el.textContent = pad2(map[k]);
  });
  $$('[data-link="github"]').forEach(a => {
    if (cfg.github) {
      a.href = 'https://github.com/' + cfg.github;
      a.target = '_blank'; a.rel = 'noopener';
      a.classList.remove('pending');
      const s = a.querySelector('span'); if (s) s.textContent = '@' + cfg.github;
    } else {
      a.removeAttribute('href'); a.classList.add('pending');
      const s = a.querySelector('span'); if (s) s.textContent = 'GitHub（待填写）';
    }
  });
  $$('[data-link="email"]').forEach(a => {
    if (cfg.email) {
      a.href = 'mailto:' + cfg.email;
      a.classList.remove('pending');
      const s = a.querySelector('span'); if (s) s.textContent = cfg.email;
    } else {
      a.removeAttribute('href'); a.classList.add('pending');
      const s = a.querySelector('span'); if (s) s.textContent = 'Email（待填写）';
    }
  });
}

/* ============================================================
   BOOT
   ============================================================ */
renderShell();
initFx();
initGlitch();
initHome();
if ($('#intro')) initIntro(); else setTimeout(() => initReveal(), reduce ? 0 : 460);
initArchive();
initPost();
initAbout();

})();
