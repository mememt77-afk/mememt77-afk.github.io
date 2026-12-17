/* ===== AI beauty try-on · app ===== */
(function () {
  'use strict';
  var A = window.APP;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var LS = 'cp:' + A.id + ':v1';
  var DEF = { key: '', shop: A.shopDefault, model: 'auto' };
  var S = { view: 'home', src: 'sample', gender: 'f', cat: '전체', styleId: null, refData: null, photoData: null, result: null, mode: 'slide', demo: false };
  var settings = load();
  var refCache = {};

  /* ---------- v3.4 · 체험 모드(preview=1) 무료 AI 시연 ----------
     구매 전 체험 링크에서만 우리 서버의 시연 프록시(/api/beauty-tryon)를 쓴다.
     IP + 제품별 하루 5회(네일 5회 · 헤어 5회 따로, v3.5) · 서버 전체 하루 상한(50회)은 서버가 막는다.
     원장님(내 매장) 화면은 지금처럼 본인 Gemini API 키 전용이다. */
  var PROXY = (A.proxy || 'https://damoajob.replit.app/api/beauty-tryon');
  var PV = {
    on: (new URLSearchParams(location.search).get('preview') === '1'),
    product: (A.kind === 'nail' || A.kind === 'hair') ? A.kind : 'default',
    remaining: null, limit: 5, used: 0, dayRemaining: null, loading: false, at: 0
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- v3.0 · 합성은 원장님 본인 Gemini API 키로만 ----------
     우리 서버의 무료체험 프록시(과금·개인정보 우려)는 쓰지 않는다. */

  /* ---------- storage ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return Object.assign({}, DEF);
      var o = JSON.parse(raw);
      return Object.assign({}, DEF, o || {});
    } catch (e) { return Object.assign({}, DEF); }
  }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(settings)); } catch (e) {}
  }

  /* ---------- text / branding ---------- */
  function applyBrand() {
    var name = (settings.shop || A.shopDefault).trim() || A.shopDefault;
    var i = name.lastIndexOf(' ');
    var a = i > 0 ? name.slice(0, i) : name;
    var b = i > 0 ? name.slice(i + 1) : '';
    var wm = $('#wm');
    if (wm) {
      wm.innerHTML = '<span class="wm-a"></span>' + (b ? ' <span class="wm-b"></span>' : '');
      $('.wm-a', wm).textContent = a;
      if (b) $('.wm-b', wm).textContent = b;
    }
    var hw = $('#hdr-wm');
    if (hw) {
      var j = name.lastIndexOf(' ');
      hw.textContent = '';
      var a2 = document.createElement('span');
      a2.textContent = j > 0 ? name.slice(0, j) + ' ' : name;
      hw.appendChild(a2);
      if (j > 0) { var b2 = document.createElement('b'); b2.textContent = name.slice(j + 1); hw.appendChild(b2); }
    }
    document.title = A.title + ' · ' + name;
  }

  function applyStatic() {
    $('#eyebrow').textContent = A.eyebrow;
    $('#h1').textContent = A.title;
    $('#desc').textContent = A.desc;
    $('#sec-styles-title').textContent = A.secTitle;
    $('#sec-styles-sub').textContent = A.secSub;
    $('#ref-title').textContent = A.refTitle;
    $('#ref-sub').textContent = A.refSub;
    $('#prep-eyebrow').textContent = A.prepEyebrow;
    $('#prep-title').textContent = A.prepTitle;
    $('#prep-desc').textContent = A.prepDesc;
    $('#btn-camera b').textContent = A.shotCamera;
    $('#btn-camera span').textContent = A.shotCameraSub;
    $('#btn-gallery b').textContent = A.shotGallery;
    $('#btn-gallery span').textContent = A.shotGallerySub;
    $('#tips').innerHTML = '<b>이렇게 찍으면 가장 잘 나와요</b><ul>' +
      A.tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';
    $('#tips-ref').innerHTML = '<b>이런 사진이면 잘 됩니다</b><ul>' +
      (A.refTips || []).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';
    $('#seg-gender').hidden = !A.genders;
    var gmain = $('#grid'); if (gmain) gmain.classList.toggle('ar45', A.gridClass === 'ar45');
    var gshop = $('#shop-grid'); if (gshop) gshop.classList.toggle('ar45', A.gridClass === 'ar45');
    $$('.cmp').forEach(function (c) { c.dataset.ar = A.compareRatio === 1.25 ? '125' : '1'; });
    $('#ver').textContent = A.ver;
  }

  /* ---------- current gender ---------- */
  function gset() {
    if (!A.genders) return { id: 'x', label: '', base: A.base, categories: A.categories, styles: A.styles };
    return A.genders.filter(function (g) { return g.id === S.gender; })[0] || A.genders[0];
  }
  function stylesList() { return gset().styles; }
  function styleById(id) {
    var r = null;
    (A.genders ? A.genders : [{ styles: A.styles }]).forEach(function (g) {
      (g.styles || []).forEach(function (s) { if (s.id === id) r = s; });
    });
    if (!r) (A.shopStyles || []).forEach(function (s) { if (s.id === id) r = s; });
    return r;
  }
  function curStyle() { return S.styleId ? styleById(S.styleId) : null; }
  function baseImg() { return gset().base; }

  /* ---------- compare widget ---------- */
  function buildCompare(el, beforeSrc, afterSrc, side) {
    el.classList.toggle('side', !!side);
    if (side) {
      el.dataset.ar = '';
      el.innerHTML =
        '<div class="side-cell"><img alt="전" src="' + beforeSrc + '"><span class="cmp-tag t-b">전</span></div>' +
        '<div class="side-cell"><img alt="후" src="' + afterSrc + '"><span class="cmp-tag t-a">AI</span></div>';
      return;
    }
    el.dataset.ar = A.compareRatio === 1.25 ? '125' : '1';
    el.innerHTML =
      '<div class="layer"><img alt="전" src="' + beforeSrc + '"></div>' +
      '<div class="after-wrap" style="clip-path:inset(0 0 0 50%)"><img alt="후" src="' + afterSrc + '"></div>' +
      '<span class="cmp-tag t-b">전</span><span class="cmp-tag t-a">AI</span>' +
      '<div class="cmp-line" style="left:50%"></div>' +
      '<div class="cmp-grip"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-5 6 5 6"/></svg>' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l5 6-5 6"/></svg></div>';
    attachDrag(el);
  }

  function setPct(el, pct) {
    pct = Math.max(2, Math.min(98, pct));
    var wrap = $('.after-wrap', el), line = $('.cmp-line', el), grip = $('.cmp-grip', el);
    if (!wrap) return;
    wrap.style.clipPath = 'inset(0 0 0 ' + pct + '%)';
    if (line) line.style.left = pct + '%';
    if (grip) grip.style.left = pct + '%';
  }

  function attachDrag(el) {
    var dragging = false;
    function pos(e) {
      var r = el.getBoundingClientRect();
      var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      setPct(el, (x / r.width) * 100);
    }
    el.addEventListener('pointerdown', function (e) { dragging = true; pos(e); try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', function (e) { if (dragging) pos(e); });
    el.addEventListener('pointerup', function () { dragging = false; });
    el.addEventListener('pointercancel', function () { dragging = false; });
    el.addEventListener('pointerleave', function () { dragging = false; });
  }

  /* ---------- render home ---------- */
  function renderHeroDemo() {
    var gh = A.genderHero ? (A.genderHero[S.gender] || A.heroDemoStyle) : A.heroDemoStyle;
    var st = S.styleId ? styleById(S.styleId) : (styleById(gh) || stylesList()[0]);
    var name = st ? st.name : '';
    $('#hero-demo-name').textContent = name ? name + ' 샘플' : '샘플';
    buildCompare($('#hero-cmp'), baseImg(), st ? st.img : baseImg(), false);
  }

  function renderChips() {
    var wrap = $('#chips');
    var cats = gset().categories;
    if (S.cat !== '전체' && cats.indexOf(S.cat) === -1) S.cat = '전체';
    wrap.innerHTML = cats.map(function (c) {
      return '<button class="chip' + (c === S.cat ? ' on' : '') + '" data-cat="' + c + '">' + c + '</button>';
    }).join('');
  }

  function renderGrid() {
    var list = stylesList().filter(function (s) { return S.cat === '전체' || s.cat === S.cat; });
    var sub = $('#sec-styles-sub');
    if (sub) sub.textContent = list.length + '종 · ' + (A.secSub || '');
    $('#grid').innerHTML = list.map(function (s) {
      return '<button class="card' + (S.styleId === s.id && !S.refData ? ' on' : '') + '" data-id="' + s.id + '">' +
        '<div class="ph"><img src="' + s.img + '" alt="' + s.name + '" loading="lazy">' +
        '<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span></div>' +
        '<span class="nm">' + s.name + '</span><span class="cat">' + s.cat + '</span></button>';
    }).join('');
  }

  /* ---------- 우리 매장 샘플 (추천20에서 사진과 함께 등록한 스타일) ---------- */
  function shopStyles() {
    return (A.shopStyles || []).filter(function (s) { return !!s.img; });
  }
  function renderShopGrid() {
    var wrap = $('#shop-sec'), grid = $('#shop-grid');
    if (!wrap || !grid) return;
    var list = shopStyles();
    wrap.hidden = !list.length;
    if (!list.length) { grid.innerHTML = ''; return; }
    var cnt = $('#shop-cnt');
    if (cnt) cnt.textContent = list.length + '종';
    grid.innerHTML = list.map(function (s) {
      return '<button class="card' + (S.styleId === s.id && !S.refData ? ' on' : '') + '" data-shop-id="' + esc(s.id) + '">' +
        '<div class="ph"><img src="' + esc(s.img) + '" alt="' + esc(s.name) + '" loading="lazy">' +
        '<span class="own">매장</span>' +
        '<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span></div>' +
        '<span class="nm">' + esc(s.name) + '</span><span class="cat">' + esc(s.cat || '매장 스타일') + '</span></button>';
    }).join('');
  }

  /* ---------- AI 시연: 샘플 스타일 / 내 참고 사진 ---------- */
  function setSrc(name) {
    S.src = name === 'ref' ? 'ref' : 'sample';
    $$('#seg-src .src-btn').forEach(function (b) { b.classList.toggle('on', b.dataset.src === S.src); });
    $('#pane-sample').hidden = S.src !== 'sample';
    $('#pane-ref').hidden = S.src !== 'ref';
    if (S.src === 'sample') { renderChips(); renderShopGrid(); renderGrid(); renderHeroDemo(); }
    else renderRefPane();
  }
  function renderRefPane() {
    var has = !!S.refData;
    $('#ref-on').hidden = !has;
    $('#ref-actions').hidden = !has;
    if (has) $('#ref-thumb').src = S.refData;
  }
  /* 고른 스타일(또는 참고 사진)로 바로 손님 사진 화면까지 넘어간다 */
  function toPrepare() {
    renderPrepare();
    go('prepare');
  }

  /* ---------- nav ---------- */
  function go(view) {
    if (cam.open) closeCam();
    S.view = view;
    ['home', 'prepare', 'result'].forEach(function (v) {
      $('#view-' + v).classList.toggle('on', v === view);
    });
    $$('.view.xview').forEach(function (v) { v.classList.remove('on'); });
    try { document.dispatchEvent(new CustomEvent('tryon:view', { detail: { view: view } })); } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ---------- prepare ---------- */
  function renderPrepare() {
    var st = curStyle();
    var pk = $('#picked-style');
    if (S.refData) {
      $('#picked-img').src = S.refData;
      $('#picked-name').textContent = '내 참고 사진';
      pk.hidden = false;
    } else if (st) {
      $('#picked-img').src = st.img;
      $('#picked-name').textContent = st.name + ' · ' + st.cat;
      pk.hidden = false;
    } else { pk.hidden = true; }

    var pp = $('#photo-picked');
    if (S.photoData) { $('#photo-thumb').src = S.photoData; pp.hidden = false; }
    else pp.hidden = true;

    var hasKey = !!settings.key;
    if (hasKey) {
      $('#btn-generate').textContent = A.genCta;
      $('#btn-demo').hidden = true;
      $('#prep-note').textContent = '내 사진은 저장되지 않습니다 · 합성할 때만 구글 Gemini API로 전송됩니다';
    } else if (PV.on) {
      /* 체험 모드: 손님 사진으로 실제 AI 시연 5회 */
      $('#btn-generate').textContent = PV.dayRemaining === 0
        ? '오늘 무료 체험 한도가 마감되었어요'
        : (PV.remaining === 0
          ? '무료 시연 5회를 모두 사용했어요'
          : '무료로 AI 시연하기' + (PV.remaining === null ? '' : ' (' + PV.remaining + '/5회 남음)'));
      $('#btn-demo').hidden = false;
      $('#btn-demo').textContent = '사진 없이 샘플 전/후만 보기';
      $('#prep-note').textContent = PV.dayRemaining === 0
        ? '오늘 준비된 무료 시연이 모두 찼어요 · 내일 다시 채워지고, 내 매장을 만들면 지금 바로 쓰실 수 있습니다'
        : (PV.remaining === 0
          ? '오늘 무료 시연 5회를 모두 사용했어요 · 내일 다시 채워집니다'
          : '체험 모드 · 키 없이 오늘 5회까지 실제 AI 시연이 됩니다 · 사진은 합성할 때만 전송되고 저장되지 않습니다');
    } else {
      $('#btn-generate').textContent = 'Gemini 키 넣고 AI 합성하기';
      $('#btn-demo').hidden = false;
      $('#btn-demo').textContent = '사진 없이 샘플 전/후만 보기';
      $('#prep-note').textContent = 'AI 합성은 원장님 본인 Gemini 키로 동작합니다 · ⚙️ 설정에서 10초면 등록됩니다';
    }
    $('#err').hidden = true;
    if (window.BSTrack) { try { window.BSTrack.warm(A.kind); } catch (e) {} }
  }

  function showErr(title, detail) {
    $('#err-t').textContent = title;
    $('#err-d').textContent = detail || '';
    $('#err').hidden = false;
    $('#err').scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ---------- image helpers ---------- */
  var IMG_MAX = 1024, IMG_Q = 0.92;
  var PHOTO_ERR = '사진을 읽지 못했어요. JPG/PNG 사진으로 다시 시도해 주세요';

  /* File -> resized dataURL.
     Big phone photos are decoded through a blob URL (fast, no base64 round-trip);
     FileReader is only the fallback when that path fails. */
  function readFile(file, cb) {
    var finished = false;
    function done(d) { if (finished) return; finished = true; cb(d || null); }
    var url = null;
    if (window.URL && URL.createObjectURL) {
      try { url = URL.createObjectURL(file); } catch (e) { url = null; }
    }
    if (url) {
      resizeDataURL(url, IMG_MAX, IMG_Q, function (d) {
        try { URL.revokeObjectURL(url); } catch (e) {}
        if (d) { done(d); return; }
        readFileFallback(file, done);
      });
      return;
    }
    readFileFallback(file, done);
  }
  function readFileFallback(file, cb) {
    try {
      var fr = new FileReader();
      fr.onload = function () { resizeDataURL(fr.result, IMG_MAX, IMG_Q, function (d) { cb(d || null); }); };
      fr.onerror = function () { cb(null); };
      fr.onabort = function () { cb(null); };
      fr.readAsDataURL(file);
    } catch (e) { cb(null); }
  }
  function resizeDataURL(src, maxpx, q, cb) {
    var img = new Image();
    img.onload = function () {
      var d = drawScaled(img, maxpx, q);
      if (!d) d = drawScaled(img, 640, 0.85); /* very large shots can fail at full canvas on some phones */
      cb(d || null);
    };
    img.onerror = function () { cb(null); };
    try { img.src = src; } catch (e) { cb(null); }
  }
  function drawScaled(img, maxpx, q) {
    try {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (!w || !h) return null;
      var s = Math.min(1, maxpx / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      var out = c.toDataURL('image/jpeg', q);
      return (out && out.length > 64) ? out : null;
    } catch (e) { return null; }
  }

  /* one place for every picked photo: busy overlay, clear failure, success toast */
  function pickPhoto(file, onOk, okMsg) {
    if (!file) return;
    showBusy('사진을 불러오고 있어요', '잠시만 기다려 주세요');
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true; hideBusy(); toast(PHOTO_ERR);
    }, 30000);
    readFile(file, function (d) {
      if (settled) return;
      settled = true; clearTimeout(timer); hideBusy();
      if (!d) { toast(PHOTO_ERR); return; }
      onOk(d);
      if (okMsg) toast(okMsg);
    });
  }

  /* 손님 사진 반영 (갤러리·네이티브 촬영·앱 카메라 공통) */
  function setPhoto(d) {
    S.photoData = d;
    var th = $('#photo-thumb'); if (th) th.src = d;
    var pp = $('#photo-picked'); if (pp) pp.hidden = false;
    var er = $('#err'); if (er) er.hidden = true;
  }

  /* ============================================================
     v2.4 · 프로 카메라 HUD — 구도 가이드 + 비네트 마스크 + 격자
     - [카메라로 촬영]을 누르면 앱 안에서 카메라를 열고, 전문 카메라
       뷰파인더처럼 어두운 비네트 · 3×3 격자 · 얇은 실루엣 가이드를 겹친다.
     - 상단 바에서 가이드(비네트 포함)와 격자를 켜고 끌 수 있다.
     - 권한 거부·미지원이면 기존 <input capture> 네이티브 촬영으로 넘긴다.
     ============================================================ */
  var cam = { open: false, stream: null, facing: null, mirror: false, guide: true, grid: true };

  function camInfo() {
    return A.kind === 'nail'
      ? { face: 'environment', tip: '손을 라인에 최대한 맞춰 주세요' }
      : { face: 'user', tip: '얼굴을 라인에 최대한 맞춰 주세요' };
  }
  function canCam() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  /* v2.7 · 카메라 모달을 지금 실제로 보이는 영역에 맞춘다.
     안드로이드 Chrome Custom Tab·삼성 인터넷은 주소창과 내비게이션 바가 화면을 덮은 채로
     fixed 레이아웃 뷰포트를 잡는다. 그래서 inset:0 / 100vh로 열면 상단 ✕·가이드 토글,
     추적 배지, 하단 셔터 버튼이 화면 밖으로 잘렸다.
     visualViewport의 실측 사각형으로 상자를 잡고, 브라우저 UI가 겹치는 경우에는
     컨트롤 바를 그만큼 안쪽으로 밀어 1px도 잘리지 않게 한다. */
  var camFit = { timer: 0, sig: '' };

  function fitCamBox() {
    var el = $('#cam'); if (!el || el.hidden) return;
    var de = document.documentElement;
    var vv = window.visualViewport;
    var ok = !!(vv && vv.width > 120 && vv.height > 120);
    var vw = ok ? vv.width : (window.innerWidth || de.clientWidth);
    var vh = ok ? vv.height : (window.innerHeight || de.clientHeight);
    var vt = ok ? (vv.offsetTop || 0) : 0;
    var vl = ok ? (vv.offsetLeft || 0) : 0;
    var layH = de.clientHeight || vh;
    /* 오프셋 없이 레이아웃 뷰포트만 더 크다 = 브라우저 UI가 위아래를 덮고 있다.
       어느 쪽이 얼마나 가리는지 알 수 없으니 절반씩 안쪽으로 밀어 둔다. */
    var guard = (!vt && layH - vh > 24) ? Math.min(56, Math.round((layH - vh) / 2) + 2) : 0;
    var sig = [Math.round(vw), Math.round(vh), Math.round(vt), Math.round(vl), guard].join('|');
    if (sig === camFit.sig) return;
    camFit.sig = sig;
    el.style.width = Math.round(vw) + 'px';
    el.style.height = Math.round(vh) + 'px';
    el.style.maxHeight = Math.round(vh) + 'px';
    el.style.top = Math.round(vt) + 'px';
    el.style.left = Math.round(vl) + 'px';
    el.style.setProperty('--cam-guard-t', guard + 'px');
    el.style.setProperty('--cam-guard-b', guard + 'px');
  }
  function watchCamBox(on) {
    if (camFit.timer) { clearInterval(camFit.timer); camFit.timer = 0; }
    camFit.sig = '';
    var el = $('#cam');
    if (!on) {
      if (el) {
        el.style.width = ''; el.style.height = ''; el.style.maxHeight = ''; el.style.top = ''; el.style.left = '';
        el.style.removeProperty('--cam-guard-t'); el.style.removeProperty('--cam-guard-b');
      }
      return;
    }
    fitCamBox();
    /* 주소창이 접히고 펴질 때·회전할 때·핀치줌할 때를 계속 따라간다(카메라가 열린 동안만) */
    camFit.timer = setInterval(fitCamBox, 250);
  }

  /* v2.5 · 실시간 AI 추적 (track.js) — 카메라가 열리면 같이 켠다.
     모델을 못 올리면 track.js가 조용히 꺼지고 v2.4 정적 가이드로 동작한다. */
  function armTrack() {
    if (!window.BSTrack) return;
    try { window.BSTrack.start({ kind: A.kind, baseTip: camInfo().tip }); } catch (e) {}
  }

  /* 프로 카메라 구도 가이드 SVG (viewBox 390×844)
     - 비네트: 중앙 촬영 영역 바깥을 rgba(0,0,0,.52)로 부드럽게 누르는 mask cutout
     - 격자: 3×3 미세 실선(rgba 8%) · 프레임: 1.5px 코너 L 브래킷 + 중앙 틱
     - 네일: 손목·손등·다섯 손가락이 한붓으로 이어지는 얇은 실루엣(1.3px)
             + 손톱 5곳 아몬드형 핑크 윤곽(1.2px)
     - 헤어: 두상·목·어깨 연속 베지어 윤곽(1.3px) + 이마·정수리 헤어라인(핑크) */
  function guideSvg() {
    var FR = { x: 28, y: 104, w: 334, h: 548 };
    var fx2 = FR.x + FR.w, fy2 = FR.y + FR.h;
    var WHITE = 'fill="none" stroke="#fff" stroke-opacity=".84" stroke-linecap="round" stroke-linejoin="round"';
    var PINK = 'fill="none" stroke="#FF2A7A" stroke-linecap="round" stroke-linejoin="round"';

    /* 비네트 마스크 · 손톱 글로우 필터 */
    var defs = '<defs>' +
      '<filter id="camVigB" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="24"/></filter>' +
      '<mask id="camVigM" maskUnits="userSpaceOnUse" x="0" y="0" width="390" height="844">' +
        '<rect x="0" y="0" width="390" height="844" fill="#fff"/>' +
        '<rect x="30" y="112" width="330" height="532" rx="56" fill="#000" filter="url(#camVigB)"/>' +
      '</mask>' +
      '<filter id="camGlow" x="-80%" y="-80%" width="260%" height="260%">' +
        '<feGaussianBlur stdDeviation="1.5" result="b"/>' +
        '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
    '</defs>';

    /* 중앙 촬영 영역 바깥만 어둡게 (mask cutout) */
    var vig = '<rect id="cam-vig" x="0" y="0" width="390" height="844" fill="#000" fill-opacity=".52" mask="url(#camVigM)"/>';

    /* 3×3 미세 그리드 */
    var gx1 = (FR.x + FR.w / 3).toFixed(1), gx2 = (FR.x + FR.w * 2 / 3).toFixed(1);
    var gy1 = (FR.y + FR.h / 3).toFixed(1), gy2 = (FR.y + FR.h * 2 / 3).toFixed(1);
    var grid = '<g id="g-grid">' +
      '<path d="M' + gx1 + ' ' + FR.y + 'V' + fy2 + 'M' + gx2 + ' ' + FR.y + 'V' + fy2 +
      'M' + FR.x + ' ' + gy1 + 'H' + fx2 + 'M' + FR.x + ' ' + gy2 + 'H' + fx2 + '" ' +
      'stroke="#fff" stroke-opacity=".085" stroke-width="1" fill="none"/>' +
    '</g>';

    /* 정밀 코너 L-프레임(1.5px) + 중앙 틱 */
    var arm = 22, r = 8;
    var frame =
      '<g fill="none" stroke="#fff" stroke-opacity=".92" stroke-width="1.5" stroke-linecap="round">' +
        '<path d="M' + FR.x + ' ' + (FR.y + arm) + 'V' + (FR.y + r) + 'q0-' + r + ' ' + r + '-' + r + 'H' + (FR.x + arm) + '"/>' +
        '<path d="M' + (fx2 - arm) + ' ' + FR.y + 'H' + (fx2 - r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + (FR.y + arm) + '"/>' +
        '<path d="M' + fx2 + ' ' + (fy2 - arm) + 'V' + (fy2 - r) + 'q0 ' + r + ' -' + r + ' ' + r + 'H' + (fx2 - arm) + '"/>' +
        '<path d="M' + (FR.x + arm) + ' ' + fy2 + 'H' + (FR.x + r) + 'q-' + r + ' 0 -' + r + ' -' + r + 'V' + (fy2 - arm) + '"/>' +
      '</g>' +
      '<path d="M195 ' + FR.y + 'v9M195 ' + fy2 + 'v-9M' + FR.x + ' 378h9M' + fx2 + ' 378h-9" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>';

    var shape;
    if (A.kind === 'nail') {
      /* 손등을 위로, 손가락을 위로 편 오른손 — 손목→엄지→검지→중지→약지→새끼→손목 한붓 그리기 */
      var HAND = 'M106 380C102 358 101 340 99 322C90 310 70 292 58 266C49 240 39 198 33 162C31 150 33 140 38 132C44 122 56 124 61 137C68 158 75 180 82 200C85 208 88 210 89 200L89 170C86 144 87 106 89 74C90 60 95 52 102 52C109 52 114 60 115 74C117 102 117 134 116 158C118 166 121 167 123 158C125 126 126 92 128 54C129 40 132 33 137 33C143 33 147 40 148 54C150 88 152 124 153 152C155 162 159 163 161 154C162 124 163 98 165 66C166 54 169 48 174 48C180 48 183 54 184 66C186 98 186 130 186 156C189 168 194 174 196 166C195 146 194 124 196 110C197 100 200 94 206 94C212 94 215 100 216 110C218 130 220 158 221 184C226 214 222 252 212 286C204 312 199 338 202 380Z';
      var NAILD = 'M0-12.5C4.8-11 8.2-5.6 8.2 1.5C8.2 8.4 4.4 12.5 0 12.5C-4.4 12.5-8.2 8.4-8.2 1.5C-8.2-5.6-4.8-11 0-12.5Z';
      var nails = [[102, 74, -2, .92], [137, 55, 0, 1], [174, 69, 2, .96], [206, 111, 6, .82], [47, 150, -20, .92]].map(function (n) {
        return '<path d="' + NAILD + '" transform="translate(' + n[0] + ' ' + n[1] + ') rotate(' + n[2] + ') scale(' + n[3] + ')" ' +
          PINK + ' stroke-opacity=".85" stroke-width="1.2" vector-effect="non-scaling-stroke"/>';
      }).join('');
      shape =
        '<g transform="translate(45 180)">' +
          '<path d="' + HAND + '" ' + WHITE + ' stroke-width="1.3"/>' +
          '<g filter="url(#camGlow)">' + nails + '</g>' +
        '</g>';
    } else {
      /* 정면 두상·목·어깨 연속 윤곽 + 이마/정수리 헤어라인 */
      var BUST = 'M30 372C46 320 92 294 121 282C129 268 132 250 131 228C104 208 76 168 72 130C68 84 104 28 150 28C196 28 232 84 228 130C224 168 196 208 169 228C168 250 171 268 179 282C208 294 254 320 270 372';
      var CHIN = 'M131 229C139 242 161 242 169 229';
      var HAIRLINE = 'M102 132C112 102 130 92 150 92C170 92 188 102 198 132';
      var CROWN = 'M122 74C130 54 170 54 178 74';
      shape =
        '<g transform="translate(45 180)">' +
          '<path d="' + BUST + '" ' + WHITE + ' stroke-width="1.3"/>' +
          '<path d="' + CHIN + '" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.1" stroke-linecap="round"/>' +
          '<g filter="url(#camGlow)">' +
            '<path d="' + HAIRLINE + '" ' + PINK + ' stroke-opacity=".85" stroke-width="1.2"/>' +
            '<path d="' + CROWN + '" ' + PINK + ' stroke-opacity=".6" stroke-width="1.1"/>' +
          '</g>' +
        '</g>';
    }

    return '<svg class="cam-svg" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      defs + vig + grid +
      '<g id="g-guide">' + frame + shape + '</g>' +
    '</svg>';
  }

  /* 가이드 · 격자 ON/OFF 상태를 HUD와 상단 토글 버튼에 반영 */
  function applyCamOpts() {
    var h = $('#cam-hud');
    if (h) { h.classList.toggle('no-guide', !cam.guide); h.classList.toggle('no-grid', !cam.grid); }
    [['#cam-guide-toggle', cam.guide], ['#cam-grid-toggle', cam.grid]].forEach(function (p) {
      var b = $(p[0]);
      if (b) { b.classList.toggle('on', p[1]); b.setAttribute('aria-pressed', p[1] ? 'true' : 'false'); }
    });
  }

  function openCam() {
    if (!canCam()) return false;
    var info = camInfo();
    cam.facing = info.face;
    var tip = $('#cam-tip'); if (tip) tip.textContent = info.tip;
    var h = $('#cam-hud'); if (h) h.innerHTML = guideSvg();
    applyCamOpts();
    var er = $('#cam-err'); if (er) er.hidden = true;
    $('#cam').hidden = false;
    cam.open = true;
    watchCamBox(true);
    startCam();
    return true;
  }

  function startCam() {
    stopCam();
    var v = $('#cam-video');
    if (!v) return;
    cam.mirror = cam.facing === 'user';
    v.classList.toggle('mirror', cam.mirror);
    var want = cam.facing === 'user' ? 'user' : 'environment';
    camTry({ audio: false, video: { facingMode: want, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .catch(function () { return camTry({ audio: false, video: true }); })
      .catch(function (e) { camFail(e); });
  }
  function camTry(constraints) {
    return navigator.mediaDevices.getUserMedia(constraints).then(function (st) {
      cam.stream = st;
      var v = $('#cam-video');
      if (!v) { st.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); return; }
      v.srcObject = st;
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
      var er = $('#cam-err'); if (er) er.hidden = true;
      armTrack();
    });
  }
  function camFail(e) {
    stopCam();
    var name = (e && e.name) || '';
    var msg = name === 'NotAllowedError' || name === 'SecurityError'
      ? '카메라 권한이 꺼져 있어요. 브라우저 주소창의 자물쇠에서 카메라를 허용한 뒤 다시 열어 주세요.'
      : (name === 'NotFoundError' || name === 'OverconstrainedError')
        ? '이 기기에서 카메라를 찾지 못했어요.'
        : '카메라를 열지 못했어요.' + (name ? ' (' + name + ')' : '');
    var t = $('#cam-err-t'); if (t) t.textContent = msg;
    var er = $('#cam-err'); if (er) er.hidden = false;
    var v = $('#cam-video'); if (v) v.classList.remove('mirror');
  }

  function stopCam() {
    if (window.BSTrack) { try { window.BSTrack.stop(); } catch (e) {} }
    if (cam.stream) {
      try { cam.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      cam.stream = null;
    }
    var v = $('#cam-video');
    if (v) { try { v.srcObject = null; } catch (e) {} }
  }
  function closeCam() {
    stopCam();
    cam.open = false;
    watchCamBox(false);
    var m = $('#cam'); if (m) m.hidden = true;
  }

  /* 지금 보이는 화면 그대로(가이드는 빼고) 한 장 캡처 → 1024px 이하 JPEG */
  function shootCam() {
    var v = $('#cam-video');
    if (!cam.stream || !v || !v.videoWidth) { toast('카메라 화면이 아직 준비되지 않았어요 · 잠시 후 다시 눌러 주세요'); return; }
    var d = null;
    try {
      var w = v.videoWidth, h = v.videoHeight;
      var s = Math.min(1, 1024 / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      var ctx = c.getContext('2d');
      if (cam.mirror) { ctx.translate(cw, 0); ctx.scale(-1, 1); }
      ctx.drawImage(v, 0, 0, cw, ch);
      d = c.toDataURL('image/jpeg', 0.92);
    } catch (e) { d = null; }
    closeCam();
    if (!d) { toast(PHOTO_ERR); return; }
    setPhoto(d);
    toast('사진이 준비됐어요');
  }
  function fetchDataURL(url) {
    if (/^data:image\//.test(url)) return Promise.resolve(url);
    if (refCache[url]) return Promise.resolve(refCache[url]);
    return fetch(url, { cache: 'force-cache' }).then(function (r) { return r.blob(); }).then(function (b) {
      return new Promise(function (res) {
        var fr = new FileReader();
        fr.onload = function () { resizeDataURL(fr.result, 1024, 0.92, function (d) { refCache[url] = d; res(d); }); };
        fr.readAsDataURL(b);
      });
    });
  }
  function b64(dataURL) { return dataURL.split(',')[1]; }
  function mime(dataURL) {
    var m = /^data:([^;]+);/.exec(dataURL || '');
    return m ? m[1] : 'image/jpeg';
  }
  /* match the result to the customer photo's framing so the before/after slider lines up */
  function fitTo(photoData, outData) {
    return new Promise(function (res) {
      var a = new Image(), b = new Image(), n = 0;
      function ready() {
        if (++n < 2) return;
        var ar = a.width / a.height;
        var long = Math.min(1024, Math.max(a.width, a.height));
        var w = Math.round(ar >= 1 ? long : long * ar);
        var h = Math.round(ar >= 1 ? long / ar : long);
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        var s = Math.max(w / b.width, h / b.height);
        var dw = b.width * s, dh = b.height * s;
        ctx.drawImage(b, (w - dw) / 2, (h - dh) / 2, dw, dh);
        res(c.toDataURL('image/jpeg', 0.95));
      }
      a.onload = ready; a.onerror = function () { res(outData); };
      b.onload = ready; b.onerror = function () { res(outData); };
      a.src = photoData; b.src = outData;
    });
  }

  /* ---------- busy ---------- */
  var busyEl = null;
  function showBusy(msg, sub) {
    if (busyEl) hideBusy();
    busyEl = document.createElement('div');
    busyEl.className = 'busy';
    busyEl.innerHTML = '<div class="busy-card"><div class="spin"></div><div class="busy-t">' +
      (msg || 'AI가 합성하고 있어요') + '</div><div class="busy-s">' + (sub || '보통 10초 정도 걸립니다') + '</div></div>';
    document.body.appendChild(busyEl);
  }
  function hideBusy() { if (busyEl) { busyEl.remove(); busyEl = null; } }

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.hidden = true; }, 2400);
  }

  /* ---------- Gemini ---------- */
  function errorOf(status, data) {
    var msg = (data && data.error && data.error.message) || '';
    var det = (data && data.error && data.error.details) || [];
    var reason = '';
    det.forEach(function (d) { if (d && d.reason) reason = d.reason; });
    var nextModel = false;
    if (status === 400 && /API key not valid|API_KEY_INVALID/.test(msg + ' ' + reason))
      return { title: 'API 키가 올바르지 않습니다', detail: '설정에서 키를 다시 확인해 주세요. 붙여 넣을 때 앞뒤 공백이 섞이지 않았는지도 봐 주세요.', key: true };
    if (status === 403)
      return { title: '이 키로는 이미지 생성이 허용되지 않습니다', detail: 'Google Cloud에서 결제 사용 설정과 Generative Language API 사용 설정을 확인해 주세요.', key: true };
    if (status === 429) {
      if (/limit: 0/.test(msg))
        return { title: '이 키는 이미지 생성이 막혀 있습니다', detail: '구글 정책상 무료 등급 키는 이미지 생성 한도가 0입니다. 결제 사용 설정(Billing)이 된 키를 넣어 주세요.', key: true };
      return { title: '요청 한도를 넘었습니다', detail: '잠시 후 다시 시도해 주세요. 계속되면 Google AI Studio에서 사용량·결제 상태를 확인해 주세요.' };
    }
    if (status === 404) return { title: '이 키에서 모델을 찾을 수 없습니다', detail: '설정의 이미지 모델을 "자동"으로 두면 사용 가능한 모델로 다시 시도합니다.', nextModel: true };
    if (status === 400) return { title: '요청이 처리되지 않았습니다', detail: (msg || '사진이나 스타일을 바꿔 다시 시도해 주세요.') };
    if (status >= 500) return { title: '구글 서버가 잠시 응답하지 않습니다', detail: '잠시 후 다시 시도해 주세요.' };
    return { title: '생성이 되지 않았습니다', detail: msg || ('HTTP ' + status) };
  }

  function requestModel(model, photo, ref) {
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    var body = {
      contents: [{
        role: 'user',
        parts: [
          { text: A.prompt },
          { inlineData: { mimeType: mime(photo), data: b64(photo) } },
          { inlineData: { mimeType: mime(ref), data: b64(ref) } }
        ]
      }],
      generationConfig: { responseModalities: ['IMAGE'] }
    };
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 180000) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.key },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok) {
          var err = errorOf(res.status, data);
          var ex = new Error(err.title); ex.info = err; throw ex;
        }
        if (!data) { throw { info: { title: '응답을 읽지 못했습니다', detail: '다시 시도해 주세요.' } }; }
        var cand = (data.candidates || [])[0];
        var parts = (cand && cand.content && cand.content.parts) || [];
        var img = null;
        parts.forEach(function (p) { if (p.inlineData && p.inlineData.data) img = p.inlineData; });
        if (!img) {
          var fr = cand && cand.finishReason;
          var detail = fr === 'IMAGE_SAFETY' || fr === 'SAFETY'
            ? '사진이 구글 안전 필터에 걸렸습니다. 다른 사진으로 시도해 주세요.'
            : '모델이 이미지를 만들지 않았습니다' + (fr ? ' (' + fr + ')' : '') + '. 다른 사진이나 스타일로 다시 시도해 주세요.';
          throw { info: { title: '이미지가 만들어지지 않았습니다', detail: detail } };
        }
        return 'data:' + (img.mimeType || img.mime_type || 'image/png') + ';base64,' + img.data;
      });
    }).catch(function (e) {
      if (e && e.info) throw e;
      if (e && e.name === 'AbortError') throw { info: { title: '시간이 너무 오래 걸려 멈췄습니다', detail: '잠시 후 다시 시도해 주세요.' } };
      throw { info: { title: '인터넷 연결을 확인해 주세요', detail: '네트워크 오류로 구글 API에 닿지 못했습니다. (광고 차단·사내망 차단 여부도 확인)' } };
    }).then(function (v) { if (timer) clearTimeout(timer); return v; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  function callGemini(photo, ref) {
    var models = settings.model === 'auto'
      ? ['gemini-3.1-flash-image', 'gemini-2.5-flash-image']
      : [settings.model];
    var i = 0;
    function next(lastErr) {
      if (i >= models.length) throw (lastErr || { info: { title: '생성이 되지 않았습니다', detail: '다시 시도해 주세요.' } });
      var m = models[i++];
      return requestModel(m, photo, ref).catch(function (e) {
        if (e && e.info && e.info.nextModel) return next(e);
        throw e;
      });
    }
    return next(null);
  }

  /* ---------- 체험 모드 · 무료 시연 (프록시 경유) ---------- */
  function pvEmpty() { return PV.remaining === 0 || PV.dayRemaining === 0; }

  function pvPaint() {
    var bar = $('#pv-bar');
    if (bar) {
      bar.hidden = !PV.on;
      if (PV.on) {
        var dead = PV.dayRemaining === 0;
        var left = (PV.remaining === null) ? '…' : String(PV.remaining);
        bar.innerHTML = dead
          ? '<span class="pv-chip">체험 모드</span>오늘 무료 시연 마감 · 내일 다시 채워집니다'
          : '<span class="pv-chip">체험 모드</span>남은 무료 시연 <b>' + left + '</b> / ' + PV.limit + '회';
        bar.classList.toggle('out', dead || PV.remaining === 0);
      }
    }
  }

  function refreshTrial(force) {
    if (!PV.on || PV.loading) return;
    if (!force && PV.at && Date.now() - PV.at < 20000) return;
    PV.loading = true;
    fetch(PROXY + '/status?ts=' + Date.now() + '&product=' + encodeURIComponent(PV.product), { cache: 'no-store' }).then(function (r) {
      return r.json();
    }).then(function (d) {
      PV.loading = false;
      PV.at = Date.now();
      if (d && typeof d.remaining === 'number') {
        PV.remaining = d.remaining;
        PV.limit = d.limit || 5;
        PV.used = (typeof d.used === 'number') ? d.used : Math.max(0, PV.limit - d.remaining);
        if (typeof d.dayRemaining === 'number') PV.dayRemaining = d.dayRemaining;
      }
      pvPaint();
      if (S.view === 'prepare') renderPrepare();
    }).catch(function () { PV.loading = false; });
  }

  /* 5회 소진 · 서버 전체 한도 마감 안내 (모달) */
  function pvLimitModal(dead) {
    var m = $('#pv-limit');
    if (!m) { showErr(dead ? '오늘 무료 체험 한도가 마감되었습니다' : '무료 시연 5회를 모두 사용했습니다',
      '내 매장을 만들고 Gemini API 키를 연결하면 장당 40~90원으로 무제한 사용하실 수 있습니다.'); return; }
    var t = $('#pv-limit-t'), d = $('#pv-limit-d');
    if (t) t.textContent = dead ? '오늘 무료 체험 한도가 마감되었습니다' : '무료 시연 5회를 모두 사용했습니다';
    if (d) d.textContent = dead
      ? '지금 무료로 체험하는 분이 많아 오늘 준비된 시연 횟수가 모두 찼어요. 내일 다시 이용하시거나, 내 매장을 만들면 지금 바로 쓰실 수 있습니다.'
      : '내 매장을 만들고 Gemini API 키를 연결하면 장당 40~90원으로 무제한 사용하실 수 있습니다.';
    m.hidden = false;
  }

  function callProxy(photo, ref) {
    var body = {
      product: PV.product,
      prompt: A.prompt,
      photoBase64: b64(photo), photoMime: mime(photo),
      refBase64: b64(ref), refMime: mime(ref)
    };
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 180000) : null;
    return fetch(PROXY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (d && typeof d.remaining === 'number') {
          PV.remaining = d.remaining;
          PV.limit = d.limit || 5;
          PV.used = (typeof d.used === 'number') ? d.used : Math.max(0, PV.limit - d.remaining);
          if (typeof d.dayRemaining === 'number') PV.dayRemaining = d.dayRemaining;
          pvPaint();
        }
        if (!res.ok) {
          if (res.status === 429) {
            PV.remaining = 0;
            PV.dayRemaining = 0;
            var ex = new Error('LIMIT');
            ex.info = {
              title: (d && d.error === 'DAY_LIMIT') ? '오늘 무료 체험 한도가 마감되었습니다' : '무료 시연 5회를 모두 사용했습니다',
              detail: (d && d.message) || '',
              limit: true,
              dead: !!(d && d.error === 'DAY_LIMIT')
            };
            throw ex;
          }
          throw { info: { title: '무료 시연이 되지 않았습니다', detail: (d && (d.message || d.error)) || ('HTTP ' + res.status) } };
        }
        if (!d || !d.image) throw { info: { title: '응답을 읽지 못했습니다', detail: '다시 시도해 주세요.' } };
        return d.image;
      });
    }).catch(function (e) {
      if (e && e.info) throw e;
      if (e && e.name === 'AbortError') throw { info: { title: '시간이 너무 오래 걸려 멈췄습니다', detail: '잠시 후 다시 시도해 주세요.' } };
      throw { info: { title: '무료 시연 서버에 닿지 못했습니다', detail: '인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요.' } };
    }).then(function (v) { if (timer) clearTimeout(timer); return v; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  function freeTrial(st) {
    var ref = S.refData ? Promise.resolve(S.refData) : fetchDataURL(st.img);
    showBusy('무료 AI 시연이 합성하고 있어요', '처음에는 20초쯤 걸릴 수 있습니다');
    ref.then(function (refData) {
      return callProxy(S.photoData, refData);
    }).then(function (out) {
      return fitTo(S.photoData, out);
    }).then(function (fitted) {
      S.demo = false;
      S.result = { before: S.photoData, after: fitted, name: S.refData ? '내 참고 사진' : st.name };
      showResult();
    }).catch(function (e) {
      var info = (e && e.info) || { title: '무료 시연이 되지 않았습니다', detail: String((e && e.message) || e) };
      if (info.limit) { pvLimitModal(!!info.dead); }
      else showErr(info.title, info.detail);
    }).then(function () {
      hideBusy();
      pvPaint();
      if (S.view === 'prepare') renderPrepare();
    });
  }

  /* ---------- flow ---------- */
  function sampleStyle() {
    var gh = A.genderHero ? (A.genderHero[S.gender] || A.heroDemoStyle) : A.heroDemoStyle;
    return styleById(gh) || stylesList()[0] || null;
  }

  /* sample demo without a shop key: always sample photo vs a real style image,
     so before/after can never come out as the same picture */
  function demoResult() {
    var st = curStyle();
    var alt = st || sampleStyle();
    var before = baseImg();
    var after = alt ? alt.img : before;
    if (after === before) {
      var other = stylesList().filter(function (s) { return s.img !== before; })[0];
      if (other) after = other.img;
    }
    S.demo = true;
    S.result = { before: before, after: after, name: alt ? alt.name : '샘플' };
    S.mode = 'slide';
    showResult();
  }

  function generate() {
    var st = curStyle();
    if (!st && !S.refData) { toast('디자인을 먼저 골라 주세요'); return; }
    if (!settings.key) {
      if (PV.on) {
        if (!S.photoData) {
          showErr('사진을 먼저 올려 주세요', '체험 모드에서는 손님 사진으로 AI 시연을 합니다. 카메라로 찍거나 갤러리에서 골라 주세요. 사진 없이 샘플만 보려면 아래 "사진 없이 샘플 전/후만 보기"를 누르세요.');
          return;
        }
        if (PV.remaining === 0) { pvLimitModal(false); return; }
        if (PV.dayRemaining === 0) { pvLimitModal(true); return; }
        freeTrial(st);
        return;
      }
      showErr('Gemini API 키를 먼저 등록해 주세요', 'AI 합성은 원장님 본인 Gemini API 키로 동작합니다.\n① Google AI Studio에서 키를 발급(30초) → ② ⚙️ 설정에 붙여넣고 [키 저장] → ③ [연결 테스트]로 확인.\n키 없이도 아래 "사진 없이 샘플 전/후만 보기"로 시연은 됩니다.');
      return;
    }
    if (!S.photoData) { showErr('사진이 필요합니다', '카메라로 촬영하거나 갤러리에서 사진을 골라 주세요.'); return; }

    var ref = S.refData ? Promise.resolve(S.refData) : fetchDataURL(st.img);
    showBusy('AI가 합성하고 있어요', '보통 10초 정도 걸립니다');
    ref.then(function (refData) {
      return callGemini(S.photoData, refData);
    }).then(function (out) {
      return fitTo(S.photoData, out);
    }).then(function (fitted) {
      S.demo = false;
      S.result = { before: S.photoData, after: fitted, name: S.refData ? '내 참고 사진' : st.name };
      showResult();
    }).catch(function (e) {
      var info = (e && e.info) || { title: '생성이 되지 않았습니다', detail: String(e && e.message || e) };
      showErr(info.title, info.detail);
      if (info.key) {
        openSheet();
        var st2 = $('#key-status');
        st2.className = 'key-status bad';
        st2.textContent = info.title + ' · ' + info.detail;
      }
    }).then(function () { hideBusy(); });
  }

  function showResult() {
    var r = S.result;
    $('#res-meta').innerHTML =
      (S.demo ? '<span class="rm-chip">샘플 시연</span>' : '<span class="rm-chip">AI 합성</span>') +
      '<span class="rm-name">' + (r.name || '') + '</span>';
    $('#res-note').textContent = S.demo
      ? '샘플 이미지입니다 · ⚙️ 설정에 Gemini 키를 넣으면 내 사진으로 합성됩니다'
      : (!settings.key && PV.on
        ? '체험 모드로 만든 이미지입니다 · 오늘 ' + (PV.used || 1) + '/5회 사용' + (PV.remaining === null ? '' : ' · ' + PV.remaining + '회 남음')
        : 'AI로 만든 이미지입니다 · 실제 시술 결과와 다를 수 있습니다');
    var notice = '';
    if (S.demo && !settings.key) {
      if (S.photoData) notice = 'Gemini 키가 아직 없어 내 사진 합성을 못 했어요. ⚙️ 설정에서 키를 넣으면 손님 사진에 바로 합성됩니다. 지금은 샘플 사진으로 전·후를 보여드려요.';
      else if (S.refData) notice = 'Gemini 키가 아직 없어 내 참고 사진 합성을 못 했어요. ⚙️ 설정에서 키를 넣으면 내 참고 사진으로 합성됩니다. 지금은 기본 스타일로 보여드려요.';
    }
    $('#res-alert').hidden = !notice;
    if (notice) $('#res-alert-t').textContent = notice;
    renderResultCompare();
    go('result');
    try {
      document.dispatchEvent(new CustomEvent('tryon:result', {
        detail: { styleId: S.styleId, name: r.name, before: r.before, after: r.after, demo: S.demo, ref: !!S.refData }
      }));
    } catch (e) {}
  }

  function renderResultCompare() {
    var r = S.result;
    buildCompare($('#res-cmp'), r.before, r.after, S.mode === 'side');
    $$('.sm').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === S.mode); });
  }

  /* ---------- save png ---------- */
  function loadImg(src) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = rej;
      i.src = src;
    });
  }
  function savePng() {
    var r = S.result;
    Promise.all([loadImg(r.after), S.mode === 'side' ? loadImg(r.before) : null]).then(function (imgs) {
      var after = imgs[0], before = imgs[1];
      var c = document.createElement('canvas');
      if (S.mode === 'side' && before) {
        var gap = Math.round(after.height * 0.012);
        c.width = after.width * 2 + gap;
        c.height = after.height;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#FAF8F5'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(before, 0, 0, before.width, before.height);
        ctx.drawImage(after, after.width + gap, 0, after.width, after.height);
      } else {
        c.width = after.width; c.height = after.height;
        c.getContext('2d').drawImage(after, 0, 0);
      }
      c.toBlob(function (blob) {
        var d = new Date();
        var pad = function (n) { return ('0' + n).slice(-2); };
        var name = A.kind + '-preview-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.png';
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast('이미지를 저장했어요');
      }, 'image/png');
    }).catch(function () { toast('저장하지 못했어요. 다시 시도해 주세요'); });
  }

  /* ---------- settings sheet ---------- */
  function openSheet() {
    $('#ovl').hidden = false;
    $('#sheet').hidden = false;
    $('#f-key').value = settings.key ? '••••••••••••••••' : '';
    $('#f-key').dataset.filled = settings.key ? '1' : '';
    $('#f-shop').value = settings.shop || '';
    $('#f-model').value = settings.model || 'auto';
    renderKeyStatus();
  }
  function closeSheet() { $('#ovl').hidden = true; $('#sheet').hidden = true; }
  function renderKeyStatus() {
    var el = $('#key-status');
    el.className = 'key-status' + (settings.key ? ' ok' : '');
    el.innerHTML = settings.key
      ? '키가 저장되어 있습니다 · 이 브라우저에만 보관되고 서버로 보내지 않습니다'
      : '키 없음 · AI 합성을 하려면 내 Gemini API 키를 등록해 주세요';
  }

  function testKey() {
    if (!settings.key) { toast('먼저 키를 저장해 주세요'); return; }
    var el = $('#key-status');
    el.className = 'key-status';
    el.textContent = '연결 확인 중…';
    var url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
    fetch(url, { headers: { 'x-goog-api-key': settings.key } }).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = JSON.parse(t); } catch (e) {}
        if (!r.ok) {
          var info = errorOf(r.status, d);
          el.className = 'key-status bad';
          el.textContent = info.title + ' · ' + (info.detail || '');
          return;
        }
        var ms = (d && d.models) || [];
        var imgs = ms.filter(function (m) { return /image/i.test(m.name) && (m.supportedGenerationMethods || []).indexOf('generateContent') > -1; });
        el.className = 'key-status ok';
        el.textContent = imgs.length
          ? '연결됨 · 이미지 모델 ' + imgs.length + '종을 쓸 수 있습니다 (' + imgs.map(function (m) { return m.name.replace('models/', ''); }).slice(0, 3).join(', ') + (imgs.length > 3 ? ' 외' : '') + ')'
          : '키는 살아 있지만 이미지 모델이 보이지 않습니다. 결제 사용 설정을 확인해 주세요.';
      });
    }).catch(function () {
      el.className = 'key-status bad';
      el.textContent = '네트워크 오류로 확인하지 못했습니다';
    });
  }

  /* ---------- events ---------- */
  function wire() {
    $('#btn-settings').addEventListener('click', openSheet);
    $('#sheet-close').addEventListener('click', closeSheet);
    $('#ovl').addEventListener('click', closeSheet);

    $('#seg-src').addEventListener('click', function (e) {
      var b = e.target.closest('.src-btn'); if (!b) return;
      setSrc(b.dataset.src);
    });

    $('#seg-gender').addEventListener('click', function (e) {
      var b = e.target.closest('.sg'); if (!b) return;
      S.gender = b.dataset.gender;
      S.styleId = null;
      $$('.sg').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('#h1').textContent = A.titles ? A.titles[S.gender] : A.title;
      renderChips(); renderGrid(); renderHeroDemo(); scrollToGrid();
    });

    /* 필터 칩을 누르면 걸러진 결과가 바로 보이도록 그리드 상단으로 이동 */
    function scrollToGrid() {
      var g = $('#grid'); if (!g) return;
      var target = g.getBoundingClientRect().top + window.scrollY - 118;
      if (window.scrollY > target + 4) window.scrollTo({ top: target, behavior: 'smooth' });
    }

    $('#chips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      S.cat = b.dataset.cat;
      renderChips(); renderGrid(); scrollToGrid();
    });

    /* 샘플 카드: 고르면 바로 사진 준비 화면으로 직행 */
    $('#grid').addEventListener('click', function (e) {
      var c = e.target.closest('.card'); if (!c) return;
      S.styleId = c.dataset.id;
      S.refData = null;
      renderGrid(); renderShopGrid(); renderHeroDemo();
      toPrepare();
    });

    /* 우리 매장 샘플(추천20에서 사진과 함께 등록)도 똑같이 바로 사진 준비로 */
    var shopGrid = $('#shop-grid');
    if (shopGrid) shopGrid.addEventListener('click', function (e) {
      var c = e.target.closest('.card'); if (!c) return;
      var id = c.dataset.shopId; if (!id) return;
      S.styleId = id;
      S.refData = null;
      renderGrid(); renderShopGrid(); renderHeroDemo();
      toPrepare();
    });

    /* 내 참고 사진: <label for="file-ref"> 가 OS 피커를 직접 연다.
       고르면 바로 손님 사진(촬영/선택) 화면으로 이어진다. */
    $('#ref-clear').addEventListener('click', function () {
      S.refData = null; renderRefPane(); renderGrid(); renderHeroDemo();
    });
    $('#btn-ref-go').addEventListener('click', function () {
      if (!S.refData) { toast('참고 사진을 먼저 올려 주세요'); return; }
      toPrepare();
    });
    $('#file-ref').addEventListener('change', function () {
      var f = this.files && this.files[0];
      try { this.value = ''; } catch (e) {}
      if (!f) return;
      pickPhoto(f, function (d) {
        S.refData = d; S.styleId = null;
        renderRefPane(); renderGrid(); renderHeroDemo();
        toPrepare();
      }, '참고 사진을 선택했어요');
    });

    /* 카메라 · 갤러리 · 바꾸기: 모두 <label for=...> 이라 .click() 을 쓰지 않는다 */
    function onPhoto(input) {
      input.addEventListener('change', function () {
        var f = this.files && this.files[0];
        try { this.value = ''; } catch (e) {}
        if (!f) return;
        pickPhoto(f, function (d) { setPhoto(d); }, '사진이 준비됐어요');
      });
    }
    onPhoto($('#file-camera')); onPhoto($('#file-gallery'));

    /* [카메라로 촬영] → 앱 카메라 + 구도 가이드.
       앱 카메라를 못 쓰는 환경에서는 <label for=file-camera> 기본 동작(네이티브 촬영)을 그대로 둔다. */
    var camBtn = $('#btn-camera');
    if (camBtn) camBtn.addEventListener('click', function (e) {
      if (!canCam()) return;
      e.preventDefault();
      openCam();
    });
    var camClose = $('#cam-close'); if (camClose) camClose.addEventListener('click', closeCam);
    var camShoot = $('#cam-shoot'); if (camShoot) camShoot.addEventListener('click', shootCam);
    var camGd = $('#cam-guide-toggle'); if (camGd) camGd.addEventListener('click', function () {
      cam.guide = !cam.guide; applyCamOpts();
    });
    var camGr = $('#cam-grid-toggle'); if (camGr) camGr.addEventListener('click', function () {
      cam.grid = !cam.grid; applyCamOpts();
    });
    var camFlip = $('#cam-flip'); if (camFlip) camFlip.addEventListener('click', function () {
      cam.facing = cam.facing === 'user' ? 'environment' : 'user';
      var er = $('#cam-err'); if (er) er.hidden = true;
      startCam();
    });
    var camFb = $('#cam-fallback'); if (camFb) camFb.addEventListener('click', function () {
      closeCam();
      var i = $('#file-camera');
      if (i) { try { i.click(); } catch (e) {} }
    });
    var camEc = $('#cam-err-close'); if (camEc) camEc.addEventListener('click', closeCam);

    $('#btn-generate').addEventListener('click', generate);
    $('#btn-demo').addEventListener('click', demoResult);
    var pvlc = $('#pv-limit-close');
    if (pvlc) pvlc.addEventListener('click', function () { $('#pv-limit').hidden = true; });
    var pvln = $('#pv-limit-new');
    if (pvln) pvln.addEventListener('click', function () {
      $('#pv-limit').hidden = true;
      if (window.SALON && window.SALON.leavePreview) window.SALON.leavePreview();
    });
    $('#btn-back-home').addEventListener('click', function () { go('home'); setSrc(S.src); });
    $('#picked-change').addEventListener('click', function () { go('home'); setSrc(S.refData ? 'ref' : 'sample'); });
    $('#err-close').addEventListener('click', function () { $('#err').hidden = true; });

    $('#btn-back-prep').addEventListener('click', function () { renderPrepare(); go('prepare'); });
    $('#btn-again').addEventListener('click', function () { renderPrepare(); go('prepare'); });
    $('#btn-other').addEventListener('click', function () { go('home'); setSrc('sample'); });
    $('#btn-save').addEventListener('click', savePng);
    $('#res-alert-key').addEventListener('click', function () { openSheet(); });
    $$('.sm').forEach(function (b) {
      b.addEventListener('click', function () { S.mode = b.dataset.mode; renderResultCompare(); });
    });

    /* settings actions */
    $('#key-eye').addEventListener('click', function () {
      var i = $('#f-key');
      if (i.dataset.filled) { toast('저장된 키는 다시 보여주지 않습니다'); return; }
      i.type = i.type === 'password' ? 'text' : 'password';
      this.textContent = i.type === 'password' ? '보기' : '숨김';
    });
    $('#f-key').addEventListener('input', function () { this.dataset.filled = ''; });
    $('#key-save').addEventListener('click', function () {
      var v = $('#f-key').value.trim();
      if ($('#f-key').dataset.filled) { toast('이미 저장된 키입니다'); return; }
      if (!v) { toast('키를 입력해 주세요'); return; }
      if (/\s/.test(v)) { toast('키에 공백이 들어갔습니다. 다시 확인해 주세요'); return; }
      settings.key = v; save(); renderKeyStatus(); $('#f-key').dataset.filled = '1';
      $('#f-key').value = '••••••••••••••••';
      toast('키를 저장했어요');
    });
    $('#key-del').addEventListener('click', function () {
      settings.key = ''; save(); renderKeyStatus();
      $('#f-key').value = ''; $('#f-key').dataset.filled = '';
      toast('키를 삭제했어요 · AI 합성을 하려면 다시 등록해 주세요');
    });
    $('#key-test').addEventListener('click', testKey);
    $('#shop-save').addEventListener('click', function () {
      settings.shop = $('#f-shop').value.trim() || A.shopDefault;
      save(); applyBrand(); toast('매장 정보를 저장했어요');
    });
    $('#model-save').addEventListener('click', function () {
      settings.model = $('#f-model').value; save(); toast('모델을 저장했어요');
    });
    $('#all-reset').addEventListener('click', function () {
      settings = Object.assign({}, DEF); save(); applyBrand(); renderKeyStatus();
      $('#f-shop').value = settings.shop; $('#f-model').value = 'auto';
      $('#f-key').value = ''; $('#f-key').dataset.filled = '';
      toast('설정을 초기화했어요');
    });
  }

  /* ---------- v2.0 · 밤순이 샵 연동용 공개 API ---------- */
  window.TRYON = {
    /* 손님 화면: 서버에서 받은 원장님 추천 스타일로 목록을 갈아끼운다 */
    setStyles: function (list, cats) {
      var prev = S.styleId;
      A.genders = null;
      A.styles = (list || []).slice();
      A.categories = (cats && cats.length) ? cats : ['전체'];
      S.styleId = (prev && A.styles.some(function (s) { return s.id === prev; })) ? prev : null;
      if (!S.styleId) { S.refData = null; renderRefPane(); }
      $('#seg-gender').hidden = true;
      S.cat = (A.categories.indexOf(S.cat) > -1) ? S.cat : A.categories[0];
      renderChips(); renderGrid(); renderHeroDemo();
    },
    refresh: function () { renderChips(); renderShopGrid(); renderGrid(); renderHeroDemo(); },
    selectStyle: function (id) { S.styleId = id; S.refData = null; renderRefPane(); renderShopGrid(); renderGrid(); renderHeroDemo(); },
    /* 원장님 추천20(사진 있고 숨김 아닌 스타일)을 '우리 매장 샘플'로 맨 앞에 보여준다 */
    setShopStyles: function (list) {
      A.shopStyles = (list || []).slice();
      if (S.styleId && !styleById(S.styleId)) S.styleId = null;
      renderShopGrid();
      renderGrid();
      renderHeroDemo();
    },
    currentStyle: function () {
      var st = curStyle();
      return st ? { id: st.id, name: st.name, cat: st.cat, img: st.img, price: st.price || 0, minutes: st.minutes || 0, keys: (st.keyKeys || null) } : null;
    },
    result: function () { return S.result; },
    photo: function () { return S.photoData; },
    brand: function (name) {
      if (!name) return;
      settings.shop = name; save(); applyBrand();
    },
    home: function () { go('home'); },
    source: function (name) { setSrc(name); },
    openPrepare: function () { renderPrepare(); go('prepare'); },
    hasKey: function () { return !!settings.key; },
    /* 체험 모드(구매 전 ?preview=1) 전환 — salon.js 가 매장 진입 때 알려 준다 */
    setPreview: function (on) {
      PV.on = !!on;
      PV.at = 0;
      pvPaint();
      if (PV.on) refreshTrial(true);
      else { PV.remaining = null; PV.used = 0; PV.dayRemaining = null; }
      if (S.view === 'prepare') renderPrepare();
    },
    previewState: function () { return { on: PV.on, product: PV.product, remaining: PV.remaining, limit: PV.limit, used: PV.used, dayRemaining: PV.dayRemaining }; }
  };

  /* ---------- boot ---------- */
  function boot() {
    applyStatic();
    applyBrand();
    wire();
    setSrc('sample');
    pvPaint();
    if (PV.on) refreshTrial(true);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' && cam.open) closeCam();
    });
    if (A.titles) $('#h1').textContent = A.titles[S.gender];
    go('home');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
