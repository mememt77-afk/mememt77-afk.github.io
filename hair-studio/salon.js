/* ============================================================================
   밤순이 샵 · v3.0 예약관리 (원장님 전용 · 반디 톤)
   app.js(AI 시연 엔진) 위에 얹는 예약·고객·스타일 레이어.
   - 하단 4탭: 오늘 예약 → 고객이력 → 추천20 → AI 시연
   - 앱을 열면 오늘 예약이 첫 화면.
   - 손님용 QR·회원가입·예약 화면은 v2.1에서 제거했다. 이 앱은 원장님만 쓴다.
   - v2.2: 추천20에서 폰 사진으로 스타일을 추가하고, 그 샘플이 AI 시연 '우리 매장 샘플'에 자동으로 뜬다.
   - v2.3: 카메라로 촬영할 때 앱 안에서 구도 가이드(헤어 타원·네일 손)를 겹쳐 보여 준다.
   - v2.9: '오늘 예약'에 월간 달력(📅 달력) — 그 달의 지난 예약(완료·취소)과
           앞으로 예약(예정)을 한 달력에서 색으로 구분해 보여 주고, 날짜를 누르면
           그 날 목록으로 바로 넘어간다.
   - v3.0: 홈 대문(반디네일 톤) · 하단 5탭 · 원장님 PIN 인증(X-Salon-Pin) ·
           구매자 첫 실행 '내 매장 시작하기' 온보딩 · 미리보기 체험 ·
           PWA 바탕화면 설치.
   ========================================================================== */
(function () {
  'use strict';

  var A = window.APP || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var qs = new URLSearchParams(location.search);
  var API = qs.get('api') || A.api || 'https://damoajob.replit.app/api/salon';
  var KIND = A.kind || 'hair';
  var DEF_SHOP = A.shopId || (KIND + '-bamsoon');

  var LSO = 'salon:owner:' + KIND;          /* 이 기기의 매장 코드 */
  var LSI = 'salon:img:' + KIND + ':';      /* 이 기기에 저장하는 스타일 사진 (512px JPEG) */
  var LSP = 'salon:pin:' + KIND + ':';      /* 이 기기에 저장한 그 매장의 원장님 PIN */
  var LSI2 = 'salon:installoff';            /* 설치 배너 닫음 */

  var S = {
    shopId: '',
    preview: false,
    shop: {},
    homeData: null,
    askPaused: false,
    styles: [],
    date: today(),
    data: null,
    tab: 'today',
    poll: null,
    cal: { open: false, ym: '', counts: {}, cache: {}, loading: false, prog: 0, total: 0, miss: 0 }
  };

  /* ------------------------------------------------------------ helpers */
  function today() { return fmtDate(new Date()); }
  function fmtDate(d) {
    var y = d.getFullYear(), m = ('0' + (d.getMonth() + 1)).slice(-2), da = ('0' + d.getDate()).slice(-2);
    return y + '-' + m + '-' + da;
  }
  function addDays(dateStr, n) {
    var p = dateStr.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  function dayName(dateStr) {
    var p = dateStr.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  }
  function prettyDate(dateStr) {
    var p = dateStr.split('-');
    return (+p[1]) + '월 ' + (+p[2]) + '일 (' + dayName(dateStr) + ')';
  }
  function shortDate(dateStr) {
    var p = dateStr.split('-');
    return (+p[1]) + '/' + (+p[2]) + '(' + dayName(dateStr) + ')';
  }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function mins(n) {
    n = Number(n) || 0;
    var h = Math.floor(n / 60), m = n % 60;
    return (h ? h + '시간 ' : '') + (m ? m + '분' : '') || '—';
  }
  function phoneFmt(p) {
    p = String(p || '').replace(/[^0-9]/g, '');
    if (p.length === 11) return p.slice(0, 3) + '-' + p.slice(3, 7) + '-' + p.slice(7);
    if (p.length === 10) return p.slice(0, 3) + '-' + p.slice(3, 6) + '-' + p.slice(6);
    return p;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* v3.3: 목록 카드에는 가운데를 가린 번호만 (전체 번호·전화·문자는 고객 상세에서만) */
  function phoneMask(p) {
    var d = String(p || '').replace(/[^0-9]/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-****-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-***-' + d.slice(6);
    return d ? d.slice(0, 3) + '-****' : '—';
  }
  /* v3.3: 아직 오지 않은 예약을 실수로 시술완료하지 않게 한 번 물어본다 */
  function confirmFutureDone(b) {
    if (!b || !b.date || b.date <= today()) return true;
    return window.confirm('아직 예약일이 되지 않았습니다 (' + prettyDate(b.date) + ' ' + b.time + ').\n완료 처리할까요?');
  }
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.hidden = true; }, 2600);
  }

  /* ================================================= 스타일 사진 (v2.2)
     서버(/styles)는 사진 주소(https)만 받고 data URL은 저장하지 않는다.
     그래서 원장님이 폰에서 고른 사진은 512px JPEG로 줄여 이 기기에 저장하고,
     화면에서는 서버 사진보다 이 사진을 먼저 쓴다. 추천20에서 지우면 같이 지워진다. */
  function imgMap() {
    try { return JSON.parse(localStorage.getItem(LSI + S.shopId) || '{}') || {}; } catch (e) { return {}; }
  }
  function imgGet(id) { var m = imgMap(); return (id && m[id]) || ''; }
  function imgPut(id, dataURL) {
    if (!id) return;
    var m = imgMap();
    if (dataURL) m[id] = dataURL; else delete m[id];
    try {
      localStorage.setItem(LSI + S.shopId, JSON.stringify(m));
    } catch (e) {
      toast('이 기기 저장 공간이 부족해 사진을 저장하지 못했어요 · 사진을 줄이거나 지우고 다시 시도해 주세요');
    }
    renderStyles();
    syncTryon();
  }
  function imgOf(st) { return st ? (imgGet(st.id) || st.img || '') : ''; }

  /* AI 시연 탭에 넘길 '우리 매장 샘플' — 사진이 있고 숨김이 아닌 스타일만.
     원장님이 직접 올린 사진을 먼저 보여준다. */
  function tryonList() {
    var arr = (S.styles || []).filter(function (s) { return !s.hidden; })
      .map(function (s) {
        var own = !!imgGet(s.id);
        return { id: s.id, name: s.name, cat: s.cat, img: imgOf(s), price: s.price || 0, minutes: s.minutes || 0, own: own };
      })
      .filter(function (s) { return !!s.img; });
    arr.sort(function (a, b) { return (b.own ? 1 : 0) - (a.own ? 1 : 0); });
    return arr;
  }
  function syncTryon() {
    if (!window.TRYON || !window.TRYON.setShopStyles) return;
    try { window.TRYON.setShopStyles(tryonList()); } catch (e) {}
  }

  /* 폰 갤러리 · 카메라 사진 → 512px JPEG dataURL */
  var STYLE_MAX = 512, STYLE_Q = 0.75;
  var STYLE_IMG_ERR = '사진을 읽지 못했어요. JPG/PNG 사진으로 다시 시도해 주세요';
  function readStyleImg(file, cb) {
    var done = false;
    function fin(d) { if (done) return; done = true; cb(d || null); }
    var url = null;
    if (window.URL && URL.createObjectURL) { try { url = URL.createObjectURL(file); } catch (e) { url = null; } }
    if (url) {
      scaleToJpeg(url, function (d) {
        try { URL.revokeObjectURL(url); } catch (e) {}
        if (d) fin(d); else viaReader();
      });
    } else viaReader();
    function viaReader() {
      try {
        var fr = new FileReader();
        fr.onload = function () { scaleToJpeg(fr.result, fin); };
        fr.onerror = function () { fin(null); };
        fr.readAsDataURL(file);
      } catch (e) { fin(null); }
    }
  }
  function scaleToJpeg(src, cb) {
    var img = new Image();
    img.onload = function () {
      cb(drawJpeg(img, STYLE_MAX, STYLE_Q) || drawJpeg(img, 320, 0.7) || drawJpeg(img, 200, 0.6) || null);
    };
    img.onerror = function () { cb(null); };
    try { img.src = src; } catch (e) { cb(null); }
  }
  function drawJpeg(img, maxpx, q) {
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

  /* ------------------------------------------------------------ api
     v3.0: 원장님 PIN(X-Salon-Pin) 인증. PIN이 없거나 틀리면 서버가 401을 주고,
     그때 PIN 잠금 시트를 띄워 한 번만 확인하면 이 기기에 저장해 자동으로 연다.
     미리보기 체험은 X-Salon-Preview로 읽기 전용(개인정보 가림) 응답을 받는다. */

  /* v3.3: PIN은 탭 세션(sessionStorage)에만 둔다 — 새로고침해도 다시 묻지 않고,
     앱을 닫거나 [잠금]을 누르면 바로 지워진다. 예전 localStorage 값은 한 번만 옮겨 온다. */
  function pinGet(id) {
    var key = LSP + (id || S.shopId);
    try {
      var s = sessionStorage.getItem(key);
      if (s) { var a = JSON.parse(s); return typeof a === 'string' ? a : ''; }
    } catch (e) {}
    try {
      var old = localStorage.getItem(key);
      if (old) {
        var b = JSON.parse(old);
        localStorage.removeItem(key);       /* 옛 저장은 지우고 세션으로 옮긴다 */
        if (typeof b === 'string' && b) { sessionStorage.setItem(key, JSON.stringify(b)); return b; }
      }
    } catch (e) {}
    return '';
  }
  function pinSet(v, id) {
    var key = LSP + (id || S.shopId);
    try {
      if (v) sessionStorage.setItem(key, JSON.stringify(v));
      else sessionStorage.removeItem(key);
    } catch (e) {}
    try { localStorage.removeItem(key); } catch (e) {}
  }
  /* 잠금 상태 — 미리보기가 아니고 이 세션에 PIN이 없으면 예약·고객 수는 '확인 중' */
  function isLocked() { return !S.preview && !pinGet(); }

  function headersFor() {
    var h = { 'Content-Type': 'application/json' };
    var pin = pinGet();
    if (S.preview) h['X-Salon-Preview'] = '1';
    else if (pin) h['X-Salon-Pin'] = pin;
    return h;
  }

  function apiOnce(path, opt) {
    opt = opt || {};
    var headers = Object.assign(headersFor(), opt.headers || {});
    return fetch(API + '/' + path, {
      method: opt.method || 'GET',
      headers: headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined,
      cache: 'no-store'
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) {
          var err = new Error((d && d.message) || ('HTTP ' + r.status));
          err.code = (d && d.error) || r.status;
          err.status = r.status;
          err.data = d;
          throw err;
        }
        return d || {};
      });
    });
  }

  function api(path, opt) {
    opt = opt || {};
    return apiOnce(path, opt).catch(function (e) {
      if (e && e.status === 401 && !opt.__retry && !S.askPaused) {
        if (S.preview) {
          var pe = new Error('미리보기 체험은 읽기 전용입니다');
          pe.status = 401;
          throw pe;
        }
        return askPin().then(function () {
          return apiOnce(path, Object.assign({}, opt, { __retry: true }));
        });
      }
      throw e;
    });
  }

  /* ---------------- 원장님 PIN 잠금 시트 ---------------- */
  var pinPending = null;
  function askPin(msg) {
    if (pinPending) return pinPending;
    pinPending = new Promise(function (resolve, reject) {
      var wrap = $('#pinwrap'), inp = $('#pin-in'), err = $('#pin-err'), ok = $('#pin-ok'), cancel = $('#pin-cancel');
      if (!wrap) { reject(new Error('PIN 창을 열 수 없어요')); return; }
      var sub = $('#pin-sub');
      if (sub) sub.textContent = msg || '이 매장의 예약·고객 정보를 열려면 원장님 PIN 4자리가 필요합니다.';
      err.textContent = '';
      inp.value = '';
      wrap.hidden = false;
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 80);

      /* v3.3: 서버가 5회 실패 잠금(429)을 주면 남은 시간을 1초씩 세어 보여 준다 */
      var cdTimer = null;
      function cdPaint(sec) {
        var m = Math.floor(sec / 60), r = sec % 60;
        err.textContent = 'PIN을 5회 틀려 잠겼습니다 · ' + (m ? m + '분 ' + r + '초' : r + '초') + ' 뒤에 다시 시도할 수 있어요';
      }
      function cdStart(sec) {
        var left = Math.max(1, Number(sec) || 300);
        clearInterval(cdTimer);
        ok.disabled = true;
        cdPaint(left);
        cdTimer = setInterval(function () {
          left -= 1;
          if (left <= 0) {
            clearInterval(cdTimer); cdTimer = null;
            ok.disabled = false;
            err.textContent = '이제 다시 시도할 수 있어요';
            return;
          }
          cdPaint(left);
        }, 1000);
      }

      function finish(okv) {
        wrap.hidden = true;
        if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
        ok.disabled = false;
        ok.removeEventListener('click', onOk);
        cancel.removeEventListener('click', onCancel);
        inp.removeEventListener('keydown', onKey);
        pinPending = null;
        if (okv) resolve(); else reject(Object.assign(new Error('PIN 입력을 취소했어요'), { status: 401, canceled: true }));
      }
      function submit() {
        var v = (inp.value || '').replace(/[^0-9]/g, '').slice(0, 4);
        if (v.length !== 4) { err.textContent = '숫자 4자리를 입력해 주세요'; return; }
        ok.disabled = true;
        err.textContent = '확인 중…';
        apiOnce(S.shopId + '/auth', { method: 'POST', body: { pin: v } }).then(function () {
          ok.disabled = false;
          err.textContent = '';
          pinSet(v);
          finish(true);
        }).catch(function (e) {
          ok.disabled = false;
          if (e && e.status === 429) {
            cdStart((e.data && e.data.retryAfter) || 300);
            return;
          }
          err.textContent = (e && e.status === 401) ? 'PIN이 맞지 않습니다. 다시 확인해 주세요.' : (e.message || '확인하지 못했어요');
        });
      }
      function onOk() { submit(); }
      function onCancel() { finish(false); }
      function onKey(e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } }
      ok.addEventListener('click', onOk);
      cancel.addEventListener('click', onCancel);
      inp.addEventListener('keydown', onKey);
    });
    return pinPending;
  }

  /* ---------------- v3.3: 즉시 잠금 ----------------
     원장님이 자리를 비울 때 헤더의 자물쇠를 누르면 이 세션의 PIN을 지우고,
     화면에 있던 예약·고객 데이터도 비운 뒤 PIN 화면으로 돌아간다. */
  function lockNow() {
    if (S.preview) { toast('미리보기 체험은 잠그지 않아도 됩니다'); return; }
    closeSheet();
    pinSet('');
    S.data = null;
    S.homeData = null;
    S.styles = [];
    S.lastSig = '';
    S.askPaused = false;
    try { history.replaceState(null, '', '?owner=' + S.shopId + '&v=3.3'); } catch (e) {}
    paintTabs('dash');
    showX('view-dash');
    renderDash(); renderToday(); renderCustomers(); renderStyles();
    var badge = $('#tab-badge');
    if (badge) badge.hidden = true;
    askPin('잠갔습니다. 원장님 PIN을 넣으면 예약·고객 정보가 다시 보입니다.').then(function () {
      loadAdmin();
      loadHome();
      toast('잠금을 풀었어요');
    }).catch(function () {
      S.askPaused = true;
      toast('잠금 상태입니다 · PIN을 넣으면 예약·고객 정보가 보입니다');
    });
  }

  /* ------------------------------------------------------------ clipboard */
  function copyText(text, okMsg) {
    function done() { toast(okMsg || '복사했어요'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove(); done();
      } catch (e) { toast('복사하지 못했어요'); }
    }
  }

  /* ------------------------------------------------------------ views */
  function showX(id) {
    $$('.view').forEach(function (v) { v.classList.remove('on'); });
    var el = document.getElementById(id);
    if (el) el.classList.add('on');
    syncChrome(id);
    window.scrollTo(0, 0);
  }

  /* 하단 탭은 원장님 5탭 화면에서만 보이고, 사진 준비·결과 화면에서는 숨긴다 */
  function syncChrome(activeId) {
    var hideTab = activeId === 'view-prepare' || activeId === 'view-result';
    var tabbar = $('#tabbar');
    if (tabbar) tabbar.hidden = hideTab;
    var app = $('#app');
    if (app) { app.classList.toggle('no-tab', hideTab); app.classList.toggle('has-tabbar', !hideTab); }
    /* [TODAY] 공지 바는 홈 대문에서만 */
    var nt = $('#notice');
    if (nt) nt.hidden = activeId !== 'view-dash';
    var map = {
      'view-dash': 'dash', 'view-today': 'today', 'view-customers': 'customers',
      'view-styles': 'styles', 'view-home': 'ai'
    };
    if (!hideTab && map[activeId]) { S.tab = map[activeId]; paintTabs(S.tab); }
  }
  function paintTabs(name) {
    $$('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
  }

  /* ------------------------------------------------ tab switching */
  /* v3.1: 화면 위 ← 뒤로가기 — 직전에 보던 탭으로 돌아가고, 없으면 홈으로.
     (안드로이드에서 앱이 닫히지 않고 한 손으로 돌아갈 수 있게 화면 안에 둔다) */
  var navStack = [];
  function setTab(name, fromBack) {
    if (!fromBack && S.tab && S.tab !== name) {
      navStack.push(S.tab);
      if (navStack.length > 12) navStack.shift();
    }
    S.tab = name;
    S.askPaused = false;   /* 사용자가 직접 화면을 열면 잠금 시트를 다시 띄운다 */
    paintTabs(name);
    if (name === 'dash') { showX('view-dash'); loadHome(); return; }
    if (name === 'today') { showX('view-today'); loadAdmin(); return; }
    if (name === 'customers') { showX('view-customers'); loadAdmin(); return; }
    if (name === 'styles') { showX('view-styles'); loadAdmin(); return; }
    if (name === 'ai') { showX('view-home'); loadAdmin(true); return; }
  }

  function goBack() {
    var prev = navStack.pop();
    if (prev && prev !== S.tab) { setTab(prev, true); return; }
    setTab('dash', true);
  }

  /* ============================================================ BOOT
     v3.0: 이 기기에 매장 코드가 없으면 데모 매장에 붙지 않고
     '내 매장 시작하기'(상호 + 원장님 PIN) 온보딩이 먼저 뜬다. */
  function boot() {
    wireAdmin();
    wireSheetBase();
    wirePinSheet();
    wireOnboard();
    wireInstall();
    document.addEventListener('tryon:view', function (e) {
      syncChrome('view-' + (e.detail && e.detail.view));
    });
    registerSW();

    var saved = '';
    try { saved = (localStorage.getItem(LSO) || '').toLowerCase(); } catch (e) {}
    var ownerQ = (qs.get('owner') || '').toLowerCase();
    var code = ownerQ || saved;

    if (qs.get('preview') === '1') { startPreview(); return; }
    if (!code) { showOnboard(); return; }
    enterShop(code, false);
  }

  /* PWA: 서비스워커 등록 (https·localhost 에서만) */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    var secure = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (!secure) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 등록 실패는 조용히 */ });
    });
  }

  function enterShop(code, preview) {
    S.shopId = String(code).toLowerCase();
    S.preview = !!preview;
    /* v3.4: AI 시연 화면에 체험 모드(무료 시연 5회) 상태를 알린다 */
    try { if (window.TRYON && window.TRYON.setPreview) window.TRYON.setPreview(!!preview); } catch (e) {}
    /* 체험 모드의 데모 매장은 이 기기에 저장하지 않는다 — 나중에 그냥 주소만 열었을 때
       남의 매장 PIN 화면으로 들어가지 않고 '내 매장 시작하기'가 뜨도록 */
    if (!preview) { try { localStorage.setItem(LSO, S.shopId); } catch (e) {} }
    /* 주소의 다른 파라미터(api=, 설치 안내 등)는 지우지 않고 owner/preview 만 맞춘다 */
    try {
      var u = new URLSearchParams(location.search);
      u.set('v', '3.4c');
      if (preview) { u.set('preview', '1'); u.delete('owner'); }
      else { u.delete('preview'); u.set('owner', S.shopId); }
      history.replaceState(null, '', '?' + u.toString());
    } catch (e) {}
    var onb = $('#onb'); if (onb) onb.hidden = true;
    var shell = $('#shell'); if (shell) shell.hidden = false;
    var owner = $('#owner-chip'); if (owner) owner.textContent = preview ? '미리보기' : '원장님';
    paintTabs('dash');
    showX('view-dash');
    loadBrand();
    renderDash();
    startAdminPoll();
    function begin() { loadHome(); loadAdmin(); }
    if (!preview && !pinGet()) {
      /* 이 기기에 PIN이 없으면 401을 기다리지 않고 잠금 시트를 먼저 띄운다 */
      askPin().then(begin).catch(function () {
        S.askPaused = true;
        toast('원장님 PIN을 입력하면 예약·고객 정보가 보입니다');
      });
    } else {
      begin();
    }
  }

  function startPreview() {
    S.preview = true;
    enterShop(DEF_SHOP, true);
  }

  /* ---------------- 구매자 첫 실행 온보딩 ---------------- */
  function showOnboard() {
    var shell = $('#shell'); if (shell) shell.hidden = true;
    var onb = $('#onb'); if (!onb) return;
    onb.hidden = false;
    var mark = $('.onb-mark');
    if (mark) mark.textContent = 'BAMSOON · ' + String(KIND).toUpperCase();
    var start = $('#onb-start'), name = $('#onb-name'), pin = $('#onb-pin'), pin2 = $('#onb-pin2'), err = $('#onb-err');
    if (!start || start._wired) return;
    start._wired = true;
    [pin, pin2].forEach(function (el) {
      if (!el) return;
      el.addEventListener('input', function () { this.value = String(this.value || '').replace(/[^0-9]/g, '').slice(0, 4); });
    });
    start.addEventListener('click', function () {
      var nm = (name.value || '').trim();
      var p1 = (pin.value || '').replace(/[^0-9]/g, '');
      var p2 = (pin2.value || '').replace(/[^0-9]/g, '');
      function bad(msg) { err.textContent = msg; err.hidden = false; }
      err.hidden = true;
      if (nm.length < 2) return bad('매장 상호를 2자 이상 적어 주세요.');
      if (p1.length !== 4) return bad('원장님 PIN은 숫자 4자리로 정해 주세요.');
      if (p1 !== p2) return bad('PIN 두 칸이 서로 다릅니다. 다시 확인해 주세요.');
      start.disabled = true;
      start.textContent = '매장을 만드는 중…';
      var code = newShopCode_(KIND);
      apiOnce('create', { method: 'POST', body: { kind: KIND, shopId: code, name: nm, pin: p1 } })
        .then(function (d) {
          S.preview = false;
          var made = (d && d.shopId) || code;
          pinSet(p1, made);          /* 매장 코드 기준으로 먼저 저장해야 첫 조회가 잠기지 않는다 */
          toast('내 매장을 만들었어요 · ' + nm);
          enterShop(made, false);
        })
        .catch(function (e) {
          start.disabled = false;
          start.textContent = '내 매장 시작하기';
          bad(e && e.status === 409 ? '잠시 뒤 다시 시도해 주세요 (코드 충돌)' : ('매장을 만들지 못했어요 · ' + (e.message || '서버에 연결하지 못했습니다')));
        });
    });
    var pv = $('#onb-preview');
    if (pv) pv.addEventListener('click', function () { startPreview(); });

    /* 이미 쓰는 매장(다른 기기·재설치): 코드만 넣고 들어가면 PIN을 물어본다 */
    var rs = $('#onb-restore'), box = $('#onb-restore-box'), codeIn = $('#onb-code'), go = $('#onb-code-go');
    if (rs && box) rs.addEventListener('click', function () {
      box.hidden = !box.hidden;
      if (!box.hidden && codeIn) { try { codeIn.focus(); } catch (e) {} }
    });
    if (go) go.addEventListener('click', function () {
      var v = String((codeIn && codeIn.value) || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!/^[a-z0-9][a-z0-9-]{2,30}$/.test(v)) {
        err.textContent = '매장 코드를 확인해 주세요 (예: ' + KIND + '-a1b2c3)';
        err.hidden = false;
        return;
      }
      err.hidden = true;
      S.preview = false;
      try { localStorage.setItem(LSO, v); } catch (e) {}
      enterShop(v, false);
    });
  }

  function newShopCode_(kind) {
    var s = '';
    var a = 'abcdefghijkmnpqrstuvwxyz23456789';
    for (var i = 0; i < 6; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    return String(kind || KIND).toLowerCase() + '-' + s;
  }

  /* ------------------------------------------------------- brand / shop */
  function loadBrand() {
    if (window.TRYON && S.shop && S.shop.name) TRYON.brand(S.shop.name);
    var inp = $('#shop-code-input');
    if (inp && document.activeElement !== inp) inp.value = S.shopId;
    var fs = $('#f-shop');
    if (fs && document.activeElement !== fs && S.shop && S.shop.name) fs.value = S.shop.name;
    renderPinStatus();
  }

  function renderPinStatus() {
    var el = $('#pin-status');
    if (!el) return;
    if (S.preview) { el.className = 'key-status'; el.textContent = '미리보기 체험 중입니다 · 내 매장을 만들면 PIN을 정할 수 있어요'; return; }
    el.className = 'key-status' + (S.shop && S.shop.pinDefault ? ' bad' : ' ok');
    el.textContent = (S.shop && S.shop.pinDefault)
      ? '기본 PIN을 쓰고 있어요 · 아래에서 꼭 바꿔 주세요'
      : '원장님 PIN이 설정되어 있습니다 · 이 세션에서는 다시 묻지 않습니다';
  }

  /* ================================================= 데이터 */
  /* 화면 아래 목록은 이 기기에서만 바뀌므로, 예약·고객 탭에서만·시트가 닫혀 있을 때만 갱신한다.
     (매번 목록을 다시 그리면 원장님이 버튼을 누리는 순간에 화면이 바뀌어 누르기가 어려워진다) */
  function startAdminPoll() {
    clearInterval(S.poll);
    S.poll = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (isLocked()) return;              /* v3.3: 잠금 중에는 401 조회를 하지 않는다 */
      var sh = $('#sheet');
      if (sh && !sh.hidden) return;
      if (S.tab === 'dash') { loadHome(); return; }
      if (S.tab === 'today' || S.tab === 'customers') loadAdmin(true);
    }, 12000);
  }

  var adminSeq = 0;
  function loadAdmin(silent) {
    var seq = ++adminSeq;
    return api(S.shopId + '/admin?date=' + S.date).then(function (d) {
      /* 늦게 도착한 예전 응답은 버린다 — 연속으로 상태를 바꿈 때 목록이 되돌아가던 문제 */
      if (seq !== adminSeq) return;
      /* serverTime은 요청마다 바뀌므로 비교에서 뺀다 (넣으면 매번 목록을 다시 그리게 된다) */
      var sig = JSON.stringify({ date: d.date, shop: d.shop, bookings: d.bookings, summary: d.summary, styles: d.styles, customers: d.customers });
      var changed = sig !== S.lastSig;
      S.lastSig = sig;
      S.data = d;
      S.shop = d.shop || S.shop;
      S.styles = d.styles || [];
      if (d.date === today()) S.homeData = d;
      loadBrand();
      renderDash();
      if (changed) {
        renderToday();
        renderStyles();
        renderCustomers();
        syncTryon();
      }
      var up = (d.summary && d.summary.upcoming) || 0;
      var badge = $('#tab-badge');
      if (badge) { badge.textContent = up; badge.hidden = up === 0; }
    }).catch(function (e) {
      if (e && e.status === 401) { renderDash(); return; }
      if (!silent) toast('서버에 연결하지 못했어요 · ' + (e.message || ''));
    });
  }

  /* ================================================= 홈 대문 (v3.0)
     대문의 숫자는 장식이 아니라 실제 매장 데이터다.
       · [TODAY] 오늘 예약 건수 · AI 시연 샘플 수
       · 퀵메뉴: 오늘 예약 + 다음 예약 시각 / 고객 수 / 추천20 등록 수 / 샘플 수
       · 히어로: 오늘 날짜 · 매장 오픈 시간 */
  var EN_DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  function sampleCount() {
    var A2 = window.APP || {};
    if (A2.genders && A2.genders.length) {
      return A2.genders.reduce(function (n, g) { return n + ((g.styles || []).length); }, 0);
    }
    return (A2.styles || []).length;
  }
  function loadHome() {
    return api(S.shopId + '/admin?date=' + today()).then(function (d) {
      S.homeData = d;
      S.shop = d.shop || S.shop;
      S.styles = d.styles || S.styles;
      renderDash();
      loadBrand();
    }).catch(function (e) {
      if (!e || e.status !== 401) renderDash();
    });
  }
  function renderDash() {
    var d = S.homeData || (S.date === today() ? S.data : null) || null;
    var sum = (d && d.summary) || {};
    var bookings = (d && d.bookings) || [];
    var customers = (d && d.customers) || [];
    var known = !!d && !isLocked();     /* v3.3: 응답 전·잠금 상태에서는 0 대신 확인 중 */
    var nToday = sum.total || 0;
    var next = bookings.filter(function (b) { return b.status === 'confirmed'; })[0] || null;
    var nCust = customers.length;
    var nStyle = (S.styles || []).length;
    var nSample = sampleCount();

    var qToday = $('#q-today');
    if (qToday) qToday.textContent = known
      ? ('오늘 ' + nToday + '건 · ' + (next ? ('다음 ' + next.time) : '다음 없음'))
      : '오늘 확인 중';
    var qCust = $('#q-cust');
    if (qCust) qCust.textContent = known ? ('고객 ' + nCust + '명 · 시술 기록') : '고객 확인 중';
    var qStyle = $('#q-style');
    if (qStyle) qStyle.textContent = known ? ('메뉴 ' + nStyle + ' / 20 등록') : '메뉴 확인 중';
    var qAi = $('#q-ai');
    if (qAi) qAi.textContent = '샘플 ' + nSample + '종 준비됨';

    var ntA = $('#nt-a'), ntB = $('#nt-b');
    if (ntA) ntA.textContent = known ? ('오늘 예약 ' + nToday + '건') : '오늘 예약 확인 중';
    if (ntB) {
      if (S.preview) ntB.textContent = '미리보기 체험 · 읽기 전용';
      else if (S.shop && S.shop.pinDefault) ntB.textContent = '기본 PIN을 변경해 주세요';
      else ntB.textContent = 'AI 시연 ' + nSample + '종 준비됨';
    }

    var now = new Date();
    var heroDate = $('#hero-date');
    if (heroDate) {
      heroDate.textContent = ('0' + (now.getMonth() + 1)).slice(-2) + '.' + ('0' + now.getDate()).slice(-2) + ' ' + EN_DOW[now.getDay()];
    }
    /* v3.1: 대문 쇼케이스 슬라이드의 실데이터 요약 */
    var nRegular = customers.filter(function (c) { return (c.visits || 0) >= 2; }).length;
    var hsToday = $('#hs-today');
    if (hsToday) hsToday.textContent = known ? ('오늘 ' + nToday + '건') : '오늘 —';
    var hsNext = $('#hs-next');
    if (hsNext) hsNext.textContent = !known ? '다음 예약 —' : (next ? ('다음 예약 ' + next.time + ' · ' + (next.name || '')) : '다음 예약 없음');
    var hsCust = $('#hs-cust');
    if (hsCust) hsCust.textContent = known ? ('고객 ' + nCust + '명') : '고객 —';
    var hsVisit = $('#hs-visit');
    if (hsVisit) hsVisit.textContent = known ? ('단골 ' + nRegular + '명 · 시술 기록') : '고객 기록 확인 중';
    var hsStyle = $('#hs-style');
    if (hsStyle) hsStyle.textContent = known ? ('메뉴 ' + nStyle + ' / 20') : '메뉴 —';
    var hsSample = $('#hs-sample');
    if (hsSample) hsSample.textContent = '샘플 ' + nSample + '종';

    var shopLine = $('#shop-line');
    if (shopLine) {
      var nm = (S.shop && S.shop.name) || '밤순이 샵';
      shopLine.textContent = nm + ' · ' + String(KIND).toUpperCase() + ' STUDIO';
    }
    var brand = $('.brand .wordmark');
    if (brand) {
      var main = $('#wm-main');
      var nm2 = (S.shop && S.shop.name) || '';
      if (main && nm2) {
        var parts = nm2.split(' ');
        main.textContent = /[A-Za-z]/.test(parts[0]) ? parts[0].toUpperCase() : 'BAMSOON';
      }
    }
    var owner = $('#owner-chip');
    if (owner) owner.textContent = S.preview ? '미리보기' : '원장님';
    var up = sum.upcoming || 0;
    var badge = $('#tab-badge');
    if (badge) { badge.textContent = up; badge.hidden = !known || up === 0; }
  }

  /* ================================================= 홈 쇼케이스 슬라이드 (v3.1)
     대문 배너는 4개 메뉴를 옆으로 넘겨 보는 보기 전용 쇼케이스다.
     · 좌·우 스와이프(포인터)와 아래 도트로만 넘어간다.
     · 배너를 눌러도 메뉴 탭으로 이동하지 않는다 — 실제 이동은 QUICK MENU와 하단 탭바로만. */
  var hsIdx = 0;
  function hsGo(i, noAnim) {
    var track = $('#hs-track');
    if (!track) return;
    var slides = track.children;
    var n = slides.length;
    if (!n) return;
    hsIdx = ((Number(i) || 0) % n + n) % n;
    if (noAnim) track.classList.add('drag');
    track.style.transform = 'translate3d(' + (-hsIdx * 100) + '%,0,0)';
    $$('#hs-dots .dot').forEach(function (d, k) {
      d.classList.toggle('on', k === hsIdx);
      d.setAttribute('aria-current', k === hsIdx ? 'true' : 'false');
    });
    /* v3.2: 지금 보이는 슬라이드에만 .on — 무드별 색·진입 애니메이션이 여기에 걸린다 */
    for (var k = 0; k < n; k++) slides[k].classList.toggle('on', k === hsIdx);
    var hero = $('#hero');
    if (hero) {
      var mood = slides[hsIdx].getAttribute('data-mood') || 'ivory';
      hero.setAttribute('data-mood', mood);
      hero.classList.toggle('hs-dark', mood === 'dark');
    }
    if (noAnim) { void track.offsetWidth; requestAnimationFrame(function () { track.classList.remove('drag'); }); }
  }
  function wireHeroSlider() {
    var hero = $('#hero'), track = $('#hs-track');
    if (!hero || !track) return;
    $$('#hs-dots .dot').forEach(function (d) {
      d.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        hsGo(parseInt(d.dataset.slide, 10) || 0);
      });
    });
    /* v3.2: 우측 하단 ‹ › — 슬라이드만 넘긴다(메뉴 이동 없음) */
    $$('#hs-nav button').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        hsGo(hsIdx + (b.getAttribute('data-dir') === 'prev' ? -1 : 1));
      });
    });
    var down = false, sx = 0, dx = 0, w = 1;
    hero.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('#hs-dots, #hs-nav')) return;  /* 도트·화살표는 따로 눌린다 */
      down = true; sx = e.clientX; dx = 0; w = hero.clientWidth || 1;
      track.classList.add('drag');
    });
    hero.addEventListener('pointermove', function (e) {
      if (!down) return;
      dx = e.clientX - sx;
      track.style.transform = 'translate3d(' + ((-hsIdx * 100) + (dx / w) * 100) + '%,0,0)';
    });
    function end() {
      if (!down) return;
      down = false;
      track.classList.remove('drag');
      if (Math.abs(dx) > Math.min(52, w * 0.14)) hsGo(hsIdx + (dx < 0 ? 1 : -1));
      else hsGo(hsIdx);
      dx = 0;
    }
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    hsGo(0, true);
    /* 첫 장부터 살짝 떠오르게 — JS가 없으면 애니메이션 없이 그대로 보인다 */
    requestAnimationFrame(function () { hero.classList.add('hs-anim'); });
  }

  /* ================================================= 월간 달력 (v2.9)
     서버에는 월 단위 조회 API가 없다(/admin?date=하루 단위만). 그래서 그 달의
     날짜 수만큼 /admin?date=를 나눠(동시 5개) 받아 일자별 건수를 모은다.
     한 번 받은 달은 45초 동안 기억하고, 예약 상태를 바꾸면 다시 받는다.
     · 예정(confirmed)  → 핑크 배지
     · 완료(completed)  → 민트 배지
     · 취소·노쇼        → 회색 배지  → 지난 예약과 앞으로 예약이 한 눈에 보인다. */
  var CAL_TTL = 45000;
  var CAL_CONC = 8;
  var calSeq = 0;

  function ymOf(dateStr) { return String(dateStr || today()).slice(0, 7); }
  function ymLabel(ym) { var p = ym.split('-'); return (+p[0]) + '년 ' + (+p[1]) + '월'; }
  function ymShort(ym) { var p = ym.split('-'); return (+p[1]) + '월'; }
  function daysInMonth(ym) { var p = ym.split('-'); return new Date(+p[0], +p[1], 0).getDate(); }
  function firstDow(ym) { var p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).getDay(); }
  function shiftYm(ym, n) {
    var p = ym.split('-');
    var d = new Date(+p[0], +p[1] - 1 + n, 1);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }
  function tally(list) {
    var t = { total: list.length, up: 0, done: 0, other: 0 };
    (list || []).forEach(function (b) {
      if (b.status === 'completed') t.done++;
      else if (b.status === 'confirmed') t.up++;
      else t.other++;
    });
    return t;
  }

  function toggleCal() {
    S.cal.open = !S.cal.open;
    if (S.cal.open) S.cal.ym = ymOf(S.date);
    paintCal();
    if (S.cal.open) loadCalMonth(S.cal.ym);
  }
  function paintCal() {
    var card = $('#cal'), btn = $('#btn-cal');
    if (card) card.hidden = !S.cal.open;
    if (btn) {
      btn.classList.toggle('on', S.cal.open);
      btn.setAttribute('aria-expanded', S.cal.open ? 'true' : 'false');
    }
  }
  /* 예약이 바뀌면 달력 건수를 다시 받는다 */
  function calInvalidate() {
    S.cal.cache = {};
    if (S.cal.open && !S.cal.loading) loadCalMonth(S.cal.ym, true);
  }

  function loadCalMonth(ym, force) {
    if (!ym) return;
    var seq = ++calSeq;
    var key = S.shopId + '|' + ym;
    var hit = S.cal.cache[key];
    if (!force && hit && (Date.now() - hit.at) < CAL_TTL) {
      S.cal.counts = hit.counts;
      S.cal.miss = hit.miss || 0;
      S.cal.loading = false;
      renderCal();
      return;
    }
    S.cal.counts = {};
    S.cal.miss = 0;
    S.cal.loading = true;
    S.cal.prog = 0;
    S.cal.total = daysInMonth(ym);
    renderCal();

    var days = [];
    for (var i = 1; i <= S.cal.total; i++) days.push(ym + '-' + ('0' + i).slice(-2));
    var counts = {}, miss = 0, next = 0, doneN = 0;

    function worker() {
      if (seq !== calSeq || next >= days.length) return Promise.resolve();
      var ds = days[next++];
      return api(S.shopId + '/admin?date=' + ds).then(function (r) {
        if (seq !== calSeq) return;
        counts[ds] = tally(r && r.bookings);
      }).catch(function () {
        if (seq !== calSeq) return;
        miss++;
      }).then(function () {
        if (seq !== calSeq) return;
        doneN++;
        /* 받는 중에도 조금씩 그려 준다 — 31번을 다 기다리지 않게 */
        if (doneN % 6 === 0 || doneN === days.length) {
          S.cal.counts = counts; S.cal.miss = miss; S.cal.prog = doneN;
          renderCal();
        }
        return worker();
      });
    }
    var lanes = [], laneN = Math.min(CAL_CONC, days.length);
    for (var k = 0; k < laneN; k++) lanes.push(worker());
    Promise.all(lanes).then(function () {
      if (seq !== calSeq) return;
      S.cal.loading = false;
      S.cal.counts = counts;
      S.cal.miss = miss;
      S.cal.prog = doneN;
      S.cal.cache[key] = { at: Date.now(), counts: counts, miss: miss };
      renderCal();
    });
  }

  function renderCal() {
    var ym = S.cal.ym || ymOf(S.date);
    var ymEl = $('#cal-ym');
    if (!ymEl) return;
    ymEl.textContent = ymLabel(ym);

    var tot = 0, pastN = 0, futN = 0, k, t, td0 = today();
    for (k in S.cal.counts) {
      t = S.cal.counts[k];
      tot += t.total;
      if (k < td0) pastN += t.total; else futN += t.total;
    }
    var sum = $('#cal-sum');
    if (sum) {
      if (S.cal.loading) {
        sum.innerHTML = '예약을 불러오는 중… <b>' + S.cal.prog + ' / ' + S.cal.total + '일</b>';
      } else if (S.cal.miss) {
        sum.innerHTML = ymShort(ym) + ' 예약 <b>' + tot + '건</b> · ' + S.cal.miss + '일은 불러오지 못했어요';
      } else {
        sum.innerHTML = ymShort(ym) + ' 예약 <b>' + tot + '건</b> · 지난 <b>' + pastN + '</b> · 앞으로 <b>' + futN + '</b>';
      }
    }

    var n = daysInMonth(ym), fd = firstDow(ym), td = today();
    var html = '', d, ds, dow, cls, b, lab;
    for (d = 0; d < fd; d++) html += '<span class="cd blank" aria-hidden="true"></span>';
    for (d = 1; d <= n; d++) {
      ds = ym + '-' + ('0' + d).slice(-2);
      dow = (fd + d - 1) % 7;
      t = S.cal.counts[ds] || null;
      cls = 'cd';
      if (ds < td) cls += ' past';
      if (ds === td) cls += ' today';
      if (ds === S.date) cls += ' sel';
      if (dow === 0) cls += ' sun';
      else if (dow === 6) cls += ' sat';
      b = '<span class="bds">' +
        ((t && t.up) ? '<s class="u">' + t.up + '</s>' : '') +
        ((t && t.done) ? '<s class="c">' + t.done + '</s>' : '') +
        ((t && t.other) ? '<s class="o">' + t.other + '</s>' : '') +
        '</span>';
      lab = (+d) + '일 ' + ['일', '월', '화', '수', '목', '금', '토'][dow] + '요일 · ' +
        (t && t.total ? '예약 ' + t.total + '건(예정 ' + t.up + '·완료 ' + t.done + (t.other ? '·취소 ' + t.other : '') + ')' : '예약 없음');
      html += '<button type="button" class="' + cls + '" data-d="' + ds + '" aria-label="' + lab + '"' +
        (ds === S.date ? ' aria-current="date"' : '') + '>' +
        '<b>' + d + '</b>' + b + '</button>';
    }
    var grid = $('#cal-grid');
    if (grid) grid.innerHTML = html;
  }

  function pickCalDay(ds) {
    if (!ds) return;
    S.date = ds;
    S.cal.open = false;
    paintCal();
    loadAdmin();
  }

  function wireCalendar() {
    var btn = $('#btn-cal');
    if (!btn) return;
    btn.addEventListener('click', toggleCal);
    var lab = $('#day-label');
    if (lab) {
      lab.addEventListener('click', toggleCal);
      lab.setAttribute('role', 'button');
      lab.setAttribute('tabindex', '0');
      lab.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCal(); }
      });
    }
    var prev = $('#cal-prev'), next = $('#cal-next'), tod = $('#cal-today'), grid = $('#cal-grid');
    if (prev) prev.addEventListener('click', function () { S.cal.ym = shiftYm(S.cal.ym, -1); loadCalMonth(S.cal.ym); });
    if (next) next.addEventListener('click', function () { S.cal.ym = shiftYm(S.cal.ym, 1); loadCalMonth(S.cal.ym); });
    if (tod) tod.addEventListener('click', function () {
      S.date = today();
      S.cal.ym = ymOf(S.date);
      loadAdmin();
      loadCalMonth(S.cal.ym);
    });
    if (grid) grid.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-d]') : null;
      if (el) pickCalDay(el.dataset.d);
    });
  }

  /* ------------------------------------------------ 오늘 예약 탭 */
  function renderToday() {
    var d = S.data || null;
    var known = !!d && !isLocked();   /* v3.3: 불러오기 전·잠금 상태에서는 0건 대신 — */
    var sum = (d && d.summary) || {};
    var isToday = S.date === today();
    $('#day-label').innerHTML = prettyDate(S.date) + (isToday ? ' <em>오늘</em>' : '');

    $('#stats').innerHTML =
      stat(known ? sum.total : null, '건', '예약', '') +
      stat(known ? sum.completed : null, '건', '시술 완료', 'm') +
      stat(known ? sum.upcoming : null, '건', '예정', '') +
      stat(known ? sum.freeSlots : null, '타임', '빈 시간', 'g');

    var list = (d && d.bookings) || [];
    $('#cnt').textContent = known ? (list.length + '건') : '확인 중';
    $('#cnt-sub').textContent = known ? ('완료 ' + (sum.completed || 0) + ' · 예정 ' + (sum.upcoming || 0)) : '';

    if (!known) {
      $('#cards').innerHTML = '<div class="empty">예약을 불러오는 중입니다.<br>' +
        (isLocked() ? '원장님 PIN을 넣으면 예약·고객 정보가 보입니다.' : '잠시만 기다려 주세요.') + '</div>';
      return;
    }

    var done = list.filter(function (b) { return b.status === 'completed'; });
    var live = list.filter(function (b) { return b.status !== 'completed' && b.status !== 'canceled'; });
    /* 취소된 예약도 지난 날짜에서 한 눈에 보이도록 맨 아래에 함께 보여 준다 (v2.9) */
    var off = list.filter(function (b) { return b.status === 'canceled'; });
    var next = live.filter(function (b) { return b.status === 'confirmed'; })[0];
    var html = '';

    if (done.length) {
      html += '<div class="done-strip">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>' +
        '완료 ' + done.length + '건 · ' + done.slice(0, 4).map(function (b) { return b.time + ' ' + esc(b.name); }).join(' · ') +
        '</div>';
    }
    if (!list.length) {
      html += '<div class="empty">이 날 예약이 아직 없어요.<br>[직접 예약]으로 넣으면 이 화면에 바로 뜹니다.</div>';
    }
    live.concat(done).concat(off).forEach(function (b) {
      html += aptCard(b, next && b.id === next.id, done.indexOf(b) > -1, off.indexOf(b) > -1);
    });
    $('#cards').innerHTML = html;

    $$('#cards [data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () { bookingAction(btn.dataset.act, btn.dataset.id); });
    });
    /* 예약 카드 본문을 누르면 상세 시트 (안쪽 시술완료·문자복사·변경 버튼은 제외) */
    $$('#cards .apt').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('[data-act]')) return;
        openBookingSheet(el.dataset.id);
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBookingSheet(el.dataset.id); }
      });
    });
  }
  function stat(n, unit, label, dot) {
    var v = (n === null || n === undefined) ? '—' : (n || 0);
    return '<div class="stat"><div class="n">' + v + '<i>' + unit + '</i></div>' +
      '<div class="l"><u class="' + (dot || '') + '"></u>' + label + '</div></div>';
  }
  function aptCard(b, isNext, isDone, isOff) {
    var st = b.status === 'completed' ? '완료' : (b.status === 'noshow' ? '노쇼' : (b.status === 'canceled' ? '취소' : (isNext ? '다음' : '예정')));
    var img = b.aiPreviewImg || styleImg(b.styleId);
    return '<article class="apt' + (isNext ? ' next' : '') + (isDone ? ' done' : '') + (isOff ? ' off' : '') + '" data-id="' + esc(b.id) + '" tabindex="0" aria-label="' + esc(b.name) + ' ' + esc(b.time) + ' 예약 상세">' +
      '<div class="apt-top">' +
        '<div class="tm"><b>' + esc(b.time) + '</b><span>' + st + '</span></div>' +
        '<div class="thumb">' + (img ? '<img src="' + img + '" alt="">' : '') + (b.aiPreviewImg ? '<span class="ai">AI</span>' : '') + '</div>' +
        '<div class="who">' +
          '<div class="nm">' + esc(b.name) + '<span class="tag">' + esc(phoneFmt(b.phone).slice(-4)) + '····</span></div>' +
          '<div class="st"><b>' + esc(b.styleName || '스타일 미정') + '</b> · ' + mins(b.minutes) + '</div>' +
        '</div>' +
        '<div class="price">' + won(b.price) + '</div>' +
      '</div>' +
      '<div class="apt-btns">' +
        (b.status === 'confirmed'
          ? '<button class="bt pri" data-act="done" data-id="' + b.id + '">시술완료</button>'
          : '<button class="bt" data-act="confirm" data-id="' + b.id + '">예정으로</button>') +
        '<button class="bt" data-act="sms" data-id="' + b.id + '">문자복사</button>' +
        '<button class="bt" data-act="move" data-id="' + b.id + '">변경</button>' +
      '</div></article>';
  }
  function styleImg(id) {
    var st = (S.styles || []).filter(function (s) { return s.id === id; })[0];
    return st ? st.img : '';
  }
  function findBooking(id) {
    var list = (S.data && S.data.bookings) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  /* 로컬 목록에도 같은 값을 적어 둔다 — 상세 시트를 다시 그릴 때
     서버 재조회가 늦게 도착한 예전 값으로 되돌아가지 않게. */
  function applyLocal(id, patch) {
    var b = findBooking(id);
    if (b) for (var k in patch) b[k] = patch[k];
    return b;
  }
  function smsText(b) {
    return '[' + ((S.shop && S.shop.name) || '밤순이 샵') + '] ' + b.name + '님 ' +
      shortDate(b.date) + ' ' + b.time + ' ' + (b.styleName || '') + ' 예약이 확정되었습니다.';
  }
  function bookingAction(act, id) {
    var b = findBooking(id);
    if (!b) return;
    if (act === 'sms') { copyText(smsText(b), '확정 문자 문구를 복사했어요'); return; }
    if (act === 'done') {
      if (!confirmFutureDone(b)) return;
      api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { status: 'completed' } })
        .then(function () { toast('시술 완료로 바꿨어요'); calInvalidate(); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      return;
    }
    if (act === 'confirm') {
      api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { status: 'confirmed' } })
        .then(function () { toast('예정으로 되돌렸어요'); calInvalidate(); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      return;
    }
    if (act === 'move') {
      openSheetForm('예약 변경', [
        { key: 'date', label: '날짜', type: 'date', value: b.date },
        { key: 'time', label: '시간', type: 'time', value: b.time }
      ], function (v) {
        return api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { date: v.date, time: v.time } })
          .then(function () { toast('예약 시간을 바꿨어요'); closeSheet(); calInvalidate(); loadAdmin(); })
          .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      }, '변경 저장');
    }
  }

  /* ------------------------------------------------ 예약 상세 시트 (v2.5)
     카드를 누르면 열린다: 전체 전화번호·전화 걸기, 예약 내용, 고객 요약,
     바로 고쳐 저장하는 메모, 시술완료·문자복사·변경·닫기. */
  function statusText(b) {
    return b.status === 'completed' ? '완료'
      : b.status === 'noshow' ? '노쇼'
        : b.status === 'canceled' ? '취소' : '예정';
  }
  function customerOf(b) {
    var list = (S.data && S.data.customers) || [];
    var ph = String(b.phone || '').replace(/[^0-9]/g, '');
    var i;
    if (ph) for (i = 0; i < list.length; i++) {
      if (String(list[i].phone || '').replace(/[^0-9]/g, '') === ph) return list[i];
    }
    for (i = 0; i < list.length; i++) if (list[i].name === b.name) return list[i];
    return null;
  }

  function openBookingSheet(id) {
    var b = findBooking(id);
    if (!b) { toast('예약 정보를 찾지 못했어요'); return; }
    var cu = customerOf(b);
    var img = b.aiPreviewImg || styleImg(b.styleId);
    var ph = String(b.phone || '').replace(/[^0-9]/g, '');
    var live = b.status === 'confirmed';

    var custLine = cu
      ? '방문 <b>' + (cu.visits || 0) + '회</b> · 누적 <b>' + won(cu.totalSpent) + '</b>' +
        (cu.lastVisit ? ' · 최근 ' + esc(shortDate(cu.lastVisit)) : ' · 최근 방문 없음') +
        (cu.nextVisit ? ' · 다음 예약 ' + esc(shortDate(cu.nextVisit)) : '')
      : '이 매장 첫 예약이에요';

    var html =
      '<div class="grp bs-top">' +
        '<div class="bs-head">' +
          '<div class="bs-tm"><b>' + esc(b.time) + '</b><span>' + esc(shortDate(b.date)) + '</span></div>' +
          '<div class="bs-nm">' + esc(b.name) +
            '<u class="bs-badge' + (live ? ' on' : '') + '">' + statusText(b) + '</u></div>' +
        '</div>' +
        '<div class="bs-ph">' + esc(phoneFmt(b.phone)) + '</div>' +
        '<div class="sheet-row">' +
          (ph ? '<a class="mini-btn pink" href="tel:' + esc(ph) + '">전화 걸기</a>' : '') +
          '<button class="mini-btn" data-bs="sms">확정 문자 복사</button>' +
        '</div>' +
        '<div class="bs-cust">' + custLine + '</div>' +
        (cu && custMemo(cu) ? '<div class="bs-memo-ro">' + esc(custMemo(cu)) + '</div>' : '') +
      '</div>' +
      '<div class="grp">' +
        '<div class="grp-t">예약 내용</div>' +
        '<div class="bs-row">' +
          '<div><span>일시</span><b>' + esc(prettyDate(b.date)) + ' ' + esc(b.time) + '</b></div>' +
          '<div><span>스타일</span><b>' + (img ? '<img class="bs-th" src="' + esc(img) + '" alt="">' : '') + esc(b.styleName || '스타일 미정') + '</b></div>' +
          '<div><span>소요시간</span><b>' + mins(b.minutes) + '</b></div>' +
          '<div><span>금액</span><b>' + won(b.price) + '</b></div>' +
          '<div><span>접수</span><b>' + (b.source === 'owner' ? '원장님 직접' : '손님 예약') + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="grp">' +
        '<div class="grp-t">메모</div>' +
        '<div class="grp-s">상담 내용·요청 사항을 적어 두면 다음 방문 때도 보입니다.</div>' +
        '<label class="fld"><span>예약 메모 (120자까지)</span>' +
          '<textarea id="bs-memo" maxlength="120" rows="2" placeholder="예: 손톱이 약해서 짧게 · 프렌치 굵기 얇게">' + esc(b.memo || '') + '</textarea></label>' +
        '<div class="sheet-row"><button class="mini-btn pink" id="bs-memo-save">메모 저장</button></div>' +
      '</div>' +
      '<div class="grp bs-acts">' +
        '<div class="sheet-row">' +
          (b.status === 'completed'
            ? '<button class="mini-btn" data-bs="confirm">예정으로</button>'
            : (b.status === 'canceled' || b.status === 'noshow'
              ? '<button class="mini-btn" data-bs="confirm">예정으로 되돌리기</button>'
              : '<button class="mini-btn pink" data-bs="done">시술완료</button>')) +
          '<button class="mini-btn" data-bs="move">시간 변경</button>' +
          '<button class="mini-btn" data-bs="close">닫기</button>' +
        '</div>' +
        (b.status === 'confirmed'
          ? '<div class="sheet-row bs-off">' +
              '<button class="mini-btn danger" data-bs="cancel">예약 취소</button>' +
              '<button class="mini-btn danger" data-bs="noshow">노쇼</button>' +
            '</div>'
          : '') +
      '</div>';

    $('#sheet-form').innerHTML = html;
    $('#ovl').hidden = false;
    $('#sheet').hidden = false;
    $('#sheet').classList.add('form-mode');
    $('#sheet').setAttribute('aria-label', '예약 상세');
    $('#sheet-title').textContent = '예약 상세';
    var body = $('.sheet-body');
    if (body) body.scrollTop = 0;

    $$('#sheet-form [data-bs]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.dataset.bs;
        if (act === 'close') { closeSheet(); return; }
        if (act === 'sms') { copyText(smsText(b), '확정 문자 문구를 복사했어요'); return; }
        if (act === 'move') { bookingAction('move', b.id); return; }
        /* v3.3: 예약 취소·노쇼 — 백엔드 상태(canceled·noshow)로 실제 저장 */
        if (act === 'cancel' || act === 'noshow') {
          var st2 = act === 'cancel' ? 'canceled' : 'noshow';
          var q = act === 'cancel'
            ? '이 예약을 취소로 바꿀까요?\n손님 이력에는 취소로 남습니다.'
            : '이 예약을 노쇼로 바꿀까요?\n손님 이력에는 노쇼로 남습니다.';
          if (!window.confirm(q)) return;
          btn.disabled = true;
          api(S.shopId + '/bookings/' + b.id, { method: 'PATCH', body: { status: st2 } })
            .then(function () {
              applyLocal(b.id, { status: st2 });
              b.status = st2;
              toast(st2 === 'canceled' ? '예약을 취소했어요' : '노쇼로 바꿨어요');
              openBookingSheet(b.id);
              calInvalidate();
              loadAdmin(true);
            })
            .catch(function (e) { btn.disabled = false; toast(e.message || '바꾸지 못했어요'); });
          return;
        }
        var st = act === 'done' ? 'completed' : 'confirmed';
        if (act === 'done' && !confirmFutureDone(b)) return;
        api(S.shopId + '/bookings/' + b.id, { method: 'PATCH', body: { status: st } })
          .then(function () {
            applyLocal(b.id, { status: st });
            b.status = st;
            toast(st === 'completed' ? '시술 완료로 바꿨어요' : '예정으로 되돌렸어요');
            openBookingSheet(b.id);
            calInvalidate();
            loadAdmin(true);
          })
          .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      });
    });

    var saveMemo = $('#bs-memo-save');
    if (saveMemo) saveMemo.addEventListener('click', function () {
      var el = $('#bs-memo');
      var v = el ? el.value.trim().slice(0, 120) : '';
      saveMemo.disabled = true;
      api(S.shopId + '/bookings/' + b.id, { method: 'PATCH', body: { memo: v } })
        .then(function () {
          applyLocal(b.id, { memo: v });
          b.memo = v;
          saveMemo.disabled = false;
          toast(v ? '메모를 저장했어요' : '메모를 비웠어요');
          loadAdmin(true);
        })
        .catch(function (e) {
          saveMemo.disabled = false;
          toast(e.message || '메모를 저장하지 못했어요');
        });
    });
  }

  /* ------------------------------------------------ 추천20 탭 */
  function renderStyles() {
    var list = S.styles || [];
    var known = !!S.data && !isLocked();   /* v3.3: 불러오기 전·잠금 상태에서는 0 대신 확인 중 */
    $('#style-cnt').textContent = known ? (list.length + ' / 20 등록됨') : '확인 중';
    if (!known) {
      $('#style-list').innerHTML = '<div class="empty" style="margin:14px 16px">추천 스타일을 불러오는 중입니다.<br>' +
        (isLocked() ? '원장님 PIN을 넣으면 보입니다.' : '잠시만 기다려 주세요.') + '</div>';
      return;
    }

    $('#style-list').innerHTML = list.map(function (s) {
      return '<div class="srow' + (s.hidden ? ' hidden' : '') + '">' +
        '<div class="th">' + (imgOf(s) ? '<img src="' + esc(imgOf(s)) + '" alt="">' : '') + '</div>' +
        '<div class="info">' +
          '<div class="sn">' + esc(s.name) + ' <u>' + esc(s.cat || '기타') + '</u>' + (s.hidden ? ' <span class="off">숨김</span>' : '') + '</div>' +
          '<div class="sm">' + mins(s.minutes) + ' · <b>' + won(s.price) + '</b></div>' +
        '</div>' +
        '<div class="acts">' +
          '<button data-sact="edit" data-id="' + s.id + '">수정</button>' +
          '<button class="hide" data-sact="hide" data-id="' + s.id + '">' + (s.hidden ? '보이기' : '숨김') + '</button>' +
          '<button class="hide" data-sact="del" data-id="' + s.id + '">삭제</button>' +
        '</div></div>';
    }).join('') || '<div class="empty" style="margin:14px 16px">추천 스타일이 없어요. [스타일 추가]로 등록해 주세요.</div>';

    $$('#style-list [data-sact]').forEach(function (btn) {
      btn.addEventListener('click', function () { styleAction(btn.dataset.sact, btn.dataset.id); });
    });
  }

  function styleAction(act, id) {
    var st = (S.styles || []).filter(function (s) { return s.id === id; })[0];
    if (act === 'hide' && st) {
      api(S.shopId + '/styles/' + id, { method: 'PATCH', body: { hidden: !st.hidden } })
        .then(function () { toast(st.hidden ? '다시 보이게 했어요' : '목록에서 숨겼어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
    }
    if (act === 'del' && st) {
      if (!confirm('"' + st.name + '" 스타일을 삭제할까요?')) return;
      api(S.shopId + '/styles/' + id, { method: 'DELETE' })
        .then(function () { imgPut(id, ''); toast('삭제했어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '삭제하지 못했어요'); });
    }
    if (act === 'edit' && st) {
      var curImg = imgOf(st);
      openSheetForm('스타일 수정', [
        { key: 'name', label: '스타일명', value: st.name },
        { key: 'cat', label: '종류', value: st.cat },
        { key: 'minutes', label: '소요시간(분)', type: 'number', value: st.minutes },
        { key: 'price', label: '가격(원)', type: 'number', value: st.price },
        { key: 'img', type: 'image', label: '스타일 사진', value: curImg, fallback: /^https?:\/\//.test(st.img || '') ? st.img : '' },
        { key: 'imgUrl', label: '또는 사진 주소(URL)', value: /^https?:\/\//.test(st.img || '') ? st.img : '' }
      ], function (v) {
        var body = { name: v.name, cat: v.cat, minutes: +v.minutes, price: +v.price };
        if (!v.__imgChanged && /^https?:\/\//.test(v.imgUrl || '') && v.imgUrl !== st.img) body.img = v.imgUrl;
        return api(S.shopId + '/styles/' + id, { method: 'PATCH', body: body })
          .then(function () {
            if (v.__imgChanged) imgPut(id, v.img);
            else if (body.img) imgPut(id, '');
            toast('수정했어요'); closeSheet(); loadAdmin();
          })
          .catch(function (e) { toast(e.message || '수정하지 못했어요'); });
      }, '수정 저장');
    }
  }

  function addStyle() {
    if ((S.styles || []).length >= 20) { toast('추천 스타일은 20개까지예요'); return; }
    var catHint = KIND === 'nail' ? '예: 젤네일 · 프렌치 · 이달의 아트' : '예: 커트 · 펌 · 염색';
    openSheetForm('스타일 추가', [
      { key: 'name', label: '스타일명', placeholder: '예: 시스루뱅' },
      { key: 'cat', label: '종류', placeholder: catHint },
      { key: 'minutes', label: '소요시간(분)', type: 'number', value: 60 },
      { key: 'price', label: '가격(원)', type: 'number', value: 50000 },
      { key: 'img', type: 'image', label: '스타일 사진', value: '' },
      { key: 'imgUrl', label: '또는 사진 주소(URL)', placeholder: 'https://...' }
    ], function (v) {
      var body = { name: v.name, cat: v.cat, minutes: +v.minutes, price: +v.price };
      if (!v.img && /^https?:\/\//.test(v.imgUrl || '')) body.img = v.imgUrl;
      return api(S.shopId + '/styles', { method: 'POST', body: body })
        .then(function (d) {
          if (v.img && d && d.style && d.style.id) imgPut(d.style.id, v.img);
          toast(v.img ? '사진과 함께 스타일을 추가했어요' : '스타일을 추가했어요');
          closeSheet(); loadAdmin();
        })
        .catch(function (e) { toast(e.message || '추가하지 못했어요'); });
    }, '추가하기');
  }

  /* 이 기기 전용 매장 코드 발급 (1매장 1코드) */
  function renameTo(v) {
    api(S.shopId + '/rename', { method: 'POST', body: { to: v } })
      .then(function (d) {
        var oldId = S.shopId;
        var pin = pinGet(oldId);
        S.shopId = d.shopId;
        if (pin) { pinSet(pin, S.shopId); pinSet('', oldId); }
        try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
        history.replaceState(null, '', '?owner=' + S.shopId + '&v=3.3');
        toast('매장 코드를 "' + S.shopId + '"로 바꿨어요');
        loadAdmin();
      })
      .catch(function (e) { toast(e.message || '코드를 바꾸지 못했어요'); });
  }
  function newShopCode() {
    if (S.preview) { toast('미리보기에서는 코드를 바꿀 수 없어요'); return; }
    if (!confirm('이 매장 전용 코드를 새로 발급할까요?\n지금 예약·고객·스타일이 새 코드로 그대로 따라옵니다.')) return;
    renameTo(newShopCode_(KIND));
  }

  /* ------------------------------------------------ 고객이력 탭 */
  function renderCustomers() {
    var list = (S.data && S.data.customers) || [];
    var known = !!S.data && !isLocked();   /* v3.3: 불러오기 전·잠금 상태에서는 0명 대신 확인 중 */
    var q = (($('#cust-search') && $('#cust-search').value) || '').replace(/[^0-9a-zA-Z가-힣]/g, '').toLowerCase();
    var filtered = list.filter(function (c) {
      if (!q) return true;
      return (c.name || '').toLowerCase().indexOf(q) > -1 || String(c.phone || '').indexOf(q) > -1;
    });
    $('#cust-cnt').textContent = known ? ('총 ' + list.length + '명') : '확인 중';
    if (!known) {
      $('#cust-list').innerHTML = '<div class="empty" style="margin:16px">고객 기록을 불러오는 중입니다.<br>' +
        (isLocked() ? '원장님 PIN을 넣으면 보입니다.' : '잠시만 기다려 주세요.') + '</div>';
      return;
    }
    if (!filtered.length) {
      $('#cust-list').innerHTML = '<div class="empty" style="margin:16px">' +
        (list.length ? '검색 결과가 없어요.' : '아직 등록된 고객이 없어요.<br>[직접 예약]으로 예약을 넣으면 고객이 여기에 쌓입니다.') + '</div>';
      return;
    }
    $('#cust-list').innerHTML = filtered.map(function (c) {
      var ini = (c.name || '손').slice(0, 1);
      var prefs = (c.previews || []).slice(0, 4);
      var hist = (c.history || []).slice(0, 4);
      var top = (c.history || []).filter(function (b) { return b.status === 'completed'; })[0];
      var memo = custMemo(c);
      return '<section class="cust" data-cust="' + esc(c.id) + '">' +
        '<div class="avatar">' + esc(ini) + '</div>' +
        '<div class="cm">' +
          '<div class="nm">' + esc(c.name) + ' <em>님</em></div>' +
          '<div class="meta">방문 <b>' + (c.visits || 0) + '회</b>' + (c.lastVisit ? ' · 최근 ' + c.lastVisit.replace(/-/g, '.') : ' · 최근 방문 없음') + '</div>' +
          (c.nextVisit ? '<div class="nx">다음 예약 <b>' + esc(c.nextVisit.replace(/-/g, '.')) + (c.nextTime ? ' ' + esc(c.nextTime) : '') + '</b></div>' : '') +
          '<div class="tags">' +
            (top ? '<span class="p">선호 ' + esc(top.styleName || '') + '</span>' : '') +
            '<span>누적 ' + won(c.totalSpent || 0) + '</span>' +
            '<span>' + esc(phoneMask(c.phone)) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="cmemo' + (memo ? '' : ' empty') + '" type="button" data-cust="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 고객 상세와 메모 열기">' +
          '<span class="lb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4.5h12v15H6z"/><path d="M9 9.5h6M9 13h6M9 16.5h3.5"/></svg></span>' +
          '<span class="tx">' + (memo ? esc(memo) : '메모 없음 · 눌러서 입력') + '</span>' +
          '<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' +
        '</button>' +
        (prefs.length ? '<div style="width:100%"><div class="sec-label" style="padding:12px 0 6px">AI로 체험한 시안<span class="r">' + (c.previews || []).length + '장</span></div>' +
          '<div class="thumbs" style="padding:0">' + prefs.map(function (p) {
            return '<figure><div class="ph">' + (p.img ? '<img src="' + p.img + '" alt="">' : '') + '</div><figcaption>' + esc(p.styleName || '시안') + '</figcaption></figure>';
          }).join('') + '</div></div>' : '') +
        (hist.length ? '<div style="width:100%"><div class="sec-label" style="padding:12px 0 2px">시술 이력<span class="r">' + (c.history || []).length + '건</span></div>' +
          '<ol class="hist" style="padding:0">' + hist.map(function (b) {
            return '<li class="' + (b.status === 'confirmed' ? 'now' : '') + '">' +
              '<span class="dt">' + b.date.replace(/-/g, '.') + '</span>' +
              '<span class="hs"><b>' + esc(b.styleName || '스타일 미정') + '</b><span>' + b.time + ' · ' +
              (b.status === 'completed' ? '완료' : b.status === 'confirmed' ? '예약' : b.status === 'noshow' ? '노쇼' : '취소') + '</span></span>' +
              '<span class="pr">' + won(b.price) + '</span></li>';
          }).join('') + '</ol></div>' : '') +
      '</section>';
    }).join('');
  }

  /* ------------------------------------------------ 고객 메모 (v3.1)
     고객 기록에 저장된 메모가 있으면 그것을, 없으면 가장 최근 예약 메모를 보여 준다.
     저장은 그 고객의 가장 최근 예약(PATCH /bookings/:id memo)에 함께 남긴다.
     — 서버(v3.0)에는 고객 단위 메모 저장 라우트가 없어 예약 메모를 고객 메모칸으로 쓴다. */
  function custMemo(c) {
    if (!c) return '';
    if (c.memo) return c.memo;
    var h = c.history || [];
    for (var i = 0; i < h.length; i++) if (h[i].memo) return h[i].memo;
    return '';
  }
  function memoBooking(c) {
    var h = (c && c.history) || [];
    return h.length ? h[0] : null;
  }

  /* ------------------------------------------------ 고객 상세 시트 (v3.1)
     고객 카드를 누르면 열린다: 연락처·전화/문자, 방문 요약, 메모 저장,
     전체 시술 내역, AI로 체험한 시안. */
  function openCustomerSheet(cid) {
    var list = (S.data && S.data.customers) || [];
    var c = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === cid) { c = list[i]; break; }
    if (!c) { toast('고객 정보를 찾지 못했어요'); return; }
    var ph = String(c.phone || '').replace(/[^0-9]/g, '');
    var memo = custMemo(c);
    var hist = c.history || [];
    var prefs = c.previews || [];
    var tb = memoBooking(c);

    var histHtml = hist.length ? '<ol class="cs-hist">' + hist.map(function (b) {
      return '<li>' +
        '<span class="dt">' + esc(b.date.replace(/-/g, '.')) + '<i>' + esc(b.time) + '</i></span>' +
        '<span class="hs"><b>' + esc(b.styleName || '스타일 미정') + '</b><span>' + won(b.price) + ' · ' +
        (b.status === 'completed' ? '완료' : b.status === 'confirmed' ? '예정' : b.status === 'noshow' ? '노쇼' : '취소') + '</span></span>' +
        (b.memo ? '<span class="mm">메모 · ' + esc(b.memo) + '</span>' : '') +
        '</li>';
    }).join('') + '</ol>'
      : '<div class="cs-empty">아직 시술 기록이 없어요.</div>';

    var html =
      '<div class="grp cs-top">' +
        '<div class="cs-head">' +
          '<div class="cs-av">' + esc((c.name || '손').slice(0, 1)) + '</div>' +
          '<div class="cs-id"><b>' + esc(c.name) + ' <em>님</em></b><span>' + esc(phoneFmt(c.phone)) + '</span></div>' +
        '</div>' +
        '<div class="sheet-row">' +
          (ph ? '<a class="mini-btn pink" href="tel:' + esc(ph) + '">전화 걸기</a>' : '') +
          (ph ? '<a class="mini-btn" href="sms:' + esc(ph) + '">문자 보내기</a>' : '') +
        '</div>' +
        '<div class="cs-stats">' +
          '<div class="cs-stat"><b>' + (c.visits || 0) + '</b><span>방문</span></div>' +
          '<div class="cs-stat"><b>' + won(c.totalSpent || 0) + '</b><span>누적</span></div>' +
          '<div class="cs-stat"><b>' + (c.lastVisit ? c.lastVisit.replace(/-/g, '.') : '—') + '</b><span>최근 방문</span></div>' +
        '</div>' +
        '<div class="cs-next">' + (c.nextVisit
          ? '다음 예약 <b>' + esc(c.nextVisit.replace(/-/g, '.')) + (c.nextTime ? ' ' + esc(c.nextTime) : '') + '</b>'
          : '다음 예약 <b>없음</b>') + '</div>' +
      '</div>' +
      '<div class="grp">' +
        '<div class="grp-t">메모</div>' +
        '<div class="grp-s">' + (tb ? '가장 최근 예약(' + esc(shortDate(tb.date)) + ')에 함께 저장됩니다. 다음 방문 때도 보여요.' : '예약을 넣으면 메모를 남길 수 있어요.') + '</div>' +
        '<label class="fld"><span>고객 메모 (120자까지)</span>' +
          '<textarea id="cs-memo" maxlength="120" rows="3" placeholder="예: 손톱이 약해서 짧게 · 프렌치 굵기 얇게"' + (tb ? '' : ' disabled') + '>' + esc(memo) + '</textarea></label>' +
        '<div class="sheet-row"><button class="mini-btn pink" id="cs-memo-save"' + (tb ? '' : ' disabled') + '>메모 저장</button></div>' +
      '</div>' +
      '<div class="grp">' +
        '<div class="grp-t">시술 내역 · ' + hist.length + '건</div>' + histHtml +
      '</div>' +
      (prefs.length ? '<div class="grp"><div class="grp-t">AI로 체험한 시안 · ' + prefs.length + '장</div>' +
        '<div class="cs-thumbs">' + prefs.map(function (p) {
          return '<figure>' + (p.img ? '<img src="' + esc(p.img) + '" alt="">' : '') + '<figcaption>' + esc(p.styleName || '시안') + '</figcaption></figure>';
        }).join('') + '</div></div>' : '') +
      '<div class="grp"><div class="sheet-row"><button class="mini-btn" id="cs-close">닫기</button></div></div>';

    $('#sheet-form').innerHTML = html;
    $('#ovl').hidden = false;
    $('#sheet').hidden = false;
    $('#sheet').classList.add('form-mode');
    $('#sheet').setAttribute('aria-label', '고객 상세');
    $('#sheet-title').textContent = '고객 상세';
    var body = $('.sheet-body');
    if (body) body.scrollTop = 0;

    var save = $('#cs-memo-save');
    if (save && tb) save.addEventListener('click', function () {
      var el = $('#cs-memo');
      var v = el ? el.value.trim().slice(0, 120) : '';
      if (v === (tb.memo || '')) { toast('메모가 그대로예요'); return; }
      save.disabled = true;
      api(S.shopId + '/bookings/' + tb.id, { method: 'PATCH', body: { memo: v } })
        .then(function () {
          tb.memo = v;
          save.disabled = false;
          toast(v ? '메모를 저장했어요' : '메모를 비웠어요');
          renderCustomers();
          loadAdmin(true);
        })
        .catch(function (e) { save.disabled = false; toast(e.message || '메모를 저장하지 못했어요'); });
    });
    var cls = $('#cs-close');
    if (cls) cls.addEventListener('click', closeSheet);
  }

  /* ------------------------------------------------ 직접 예약 */
  function directBooking() {
    if (!(S.styles || []).length) { toast('추천 스타일을 먼저 등록해 주세요'); return; }
    openSheetForm('직접 예약', [
      { key: 'name', label: '고객명', placeholder: '김지은' },
      { key: 'phone', label: '연락처', type: 'tel', placeholder: '010-0000-0000' },
      { key: 'styleId', label: '스타일', type: 'select', options: (S.styles || []).filter(function (s) { return !s.hidden; }).map(function (s) { return { v: s.id, t: s.name + ' · ' + won(s.price) }; }) },
      { key: 'date', label: '날짜', type: 'date', value: S.date },
      { key: 'time', label: '시간', type: 'time', value: '14:00' },
      { key: 'memo', label: '메모 (선택)', placeholder: '' }
    ], function (v) {
      if (!v.name || String(v.phone).replace(/[^0-9]/g, '').length < 9) { toast('이름과 연락처를 채워 주세요'); return; }
      return api(S.shopId + '/bookings', {
        method: 'POST',
        body: { name: v.name, phone: v.phone, styleId: v.styleId, date: v.date, time: v.time, memo: v.memo, source: 'owner' }
      }).then(function () {
        toast('예약을 넣었어요'); closeSheet();
        S.date = v.date; calInvalidate(); loadAdmin();
      }).catch(function (e) { toast(e.message || '예약하지 못했어요'); });
    }, '예약 넣기');
  }

  /* ================================================= SHEET */
  /* fields: text/number/date/time/tel/select/image
     image 필드는 사진 썸네일 + [갤러리]·[카메라] 파일 선택 버튼을 그린다. */
  function openSheetForm(title, fields, onSubmit, submitLabel) {
    var html = '<div class="grp">';
    fields.forEach(function (f) {
      if (f.type === 'select') {
        html += '<label class="fld"><span>' + esc(f.label) + '</span><select data-f="' + f.key + '">' +
          (f.options || []).map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.t) + '</option>'; }).join('') +
          '</select></label>';
      } else if (f.type === 'image') {
        html += '<div class="fld img-fld">' +
          '<span>' + esc(f.label) + '</span>' +
          '<div class="img-pick">' +
            '<div class="ip-thumb" id="sf-img-thumb">' + (f.value ? '<img src="' + esc(f.value) + '" alt="">' : '<i>사진 없음</i>') + '</div>' +
            '<div class="ip-tx"><b>폰 사진을 그대로 올리면 돼요</b><span>512px로 줄여서 이 기기에 저장합니다</span></div>' +
          '</div>' +
          '<div class="sheet-row">' +
            '<label class="mini-btn pink" for="sf-file-gallery">갤러리에서 선택</label>' +
            '<label class="mini-btn" for="sf-file-camera">카메라로 찍기</label>' +
            '<button type="button" class="mini-btn danger" id="sf-img-clear"' + (f.value ? '' : ' hidden') + '>사진 지우기</button>' +
          '</div>' +
          '<input type="file" id="sf-file-gallery" class="sr-file" accept="image/*">' +
          '<input type="file" id="sf-file-camera" class="sr-file" accept="image/*" capture="environment">' +
          '</div>';
      } else {
        html += '<label class="fld"><span>' + esc(f.label) + '</span><input data-f="' + f.key + '" type="' + (f.type || 'text') + '"' +
          (f.type === 'number' ? ' inputmode="numeric"' : '') +
          ' value="' + esc(f.value == null ? '' : f.value) + '" placeholder="' + esc(f.placeholder || '') + '"></label>';
      }
    });
    html += '<div class="sheet-row"><button class="mini-btn pink" id="sheet-submit">' + esc(submitLabel || '저장') + '</button>' +
      '<button class="mini-btn" id="sheet-cancel">취소</button></div></div>';
    $('#sheet-form').innerHTML = html;
    $('#ovl').hidden = false;
    $('#sheet').hidden = false;
    $('#sheet').classList.add('form-mode');
    $('#sheet-title').textContent = title;
    var body = $('.sheet-body');
    if (body) body.scrollTop = 0;

    /* 사진 필드 상태 (고른 사진 · 바꿨는지) */
    var imgField = fields.filter(function (f) { return f.type === 'image'; })[0] || null;
    var imgState = { data: imgField ? (imgField.value || '') : '', fallback: imgField ? (imgField.fallback || '') : '', changed: false };
    if (imgField) wireImgField(imgState);

    $('#sheet-submit').addEventListener('click', function () {
      var v = {};
      $$('#sheet-form [data-f]').forEach(function (el) { v[el.dataset.f] = el.value; });
      if (imgField) { v[imgField.key] = imgState.data; v.__imgChanged = imgState.changed; }
      var out = onSubmit(v);
      if (out && out.then) out.then(function () {}).catch(function () {});
    });
    $('#sheet-cancel').addEventListener('click', closeSheet);
  }

  function wireImgField(st) {
    var thumb = $('#sf-img-thumb'), clr = $('#sf-img-clear');
    function paint(d) {
      if (thumb) thumb.innerHTML = d ? '<img src="' + esc(d) + '" alt="">' : '<i>사진 없음</i>';
      if (clr) clr.hidden = !d;
    }
    function onPick(input) {
      if (!input) return;
      input.addEventListener('change', function () {
        var f = this.files && this.files[0];
        try { this.value = ''; } catch (e) {}
        if (!f) return;
        toast('사진을 준비하는 중이에요');
        readStyleImg(f, function (d) {
          if (!d) { toast(STYLE_IMG_ERR); return; }
          st.data = d; st.changed = true; paint(d);
          toast('사진을 골랐어요 · 아래 저장을 눌러 주세요');
        });
      });
    }
    onPick($('#sf-file-gallery'));
    onPick($('#sf-file-camera'));
    if (clr) clr.addEventListener('click', function () {
      st.data = st.fallback || ''; st.changed = true; paint(st.data);
      toast('사진을 지웠어요 · 저장을 눌러 주세요');
    });
  }
  function closeSheet() {
    $('#ovl').hidden = true;
    $('#sheet').hidden = true;
    $('#sheet').classList.remove('form-mode');
    $('#sheet').setAttribute('aria-label', '매장 설정');
    $('#sheet-form').innerHTML = '';
    $('#sheet-title').textContent = '매장 설정';
  }
  function wireSheetBase() {
    var ovl = $('#ovl');
    if (!ovl) return;
    ovl.addEventListener('click', closeSheet);
    $('#sheet-close').addEventListener('click', closeSheet);
    var gear = $('#btn-settings');
    if (gear) gear.addEventListener('click', function () {
      $('#sheet').classList.remove('form-mode');
      $('#sheet-title').textContent = '매장 설정';
      var inp = $('#shop-code-input');
      if (inp) inp.value = S.shopId;
      renderPinStatus();
    });
  }

  /* ================================================= WIRING */
  function wireAdmin() {
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });
    $('#day-prev').addEventListener('click', function () { stepDay(-1); });
    $('#day-next').addEventListener('click', function () { stepDay(1); });
    $('#btn-direct').addEventListener('click', directBooking);
    $('#btn-style-add').addEventListener('click', addStyle);
    $('#btn-code-rand').addEventListener('click', newShopCode);
    $('#cust-search').addEventListener('input', renderCustomers);
    wireCalendar();

    /* v3.1: 모든 메뉴 상단 ← 뒤로가기 */
    $$('[data-back]').forEach(function (b) { b.addEventListener('click', goBack); });

    /* v3.1: 고객 카드를 누르면 상세·메모 시트 (v3.3: 전화·문자는 상세 시트에서만) */
    var clist = $('#cust-list');
    if (clist) clist.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var card = t.closest('.cust');
      if (!card) return;
      openCustomerSheet(card.getAttribute('data-cust'));
    });

    /* v3.3: 자리 비울 때 바로 잠그기 */
    var lockBtn = $('#btn-lock');
    if (lockBtn) lockBtn.addEventListener('click', lockNow);

    /* 홈 대문 퀵메뉴 · 쇼케이스 슬라이드 */
    $$('.qcard').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.go); });
    });
    wireHeroSlider();

    /* 원장님 PIN 바꾸기 */
    var pinSave = $('#pin-save');
    if (pinSave) pinSave.addEventListener('click', function () {
      if (S.preview) { toast('미리보기에서는 PIN을 바꿀 수 없어요'); return; }
      var a = ($('#pin-new').value || '').replace(/[^0-9]/g, '');
      var b = ($('#pin-new2').value || '').replace(/[^0-9]/g, '');
      if (a.length !== 4) { toast('새 PIN은 숫자 4자리로 정해 주세요'); return; }
      if (a !== b) { toast('새 PIN 두 칸이 서로 다릅니다'); return; }
      pinSave.disabled = true;
      api(S.shopId + '/settings', { method: 'PATCH', body: { pin: a } })
        .then(function () {
          pinSave.disabled = false;
          pinSet(a);
          S.shop.pinDefault = (a === '0000');
          $('#pin-new').value = ''; $('#pin-new2').value = '';
          renderPinStatus(); renderDash();
          toast('원장님 PIN을 바꿨어요');
        })
        .catch(function (e) { pinSave.disabled = false; toast(e.message || 'PIN을 바꾸지 못했어요'); });
    });
  }

  /* ---------------- PIN 시트 · 온보딩 · 설치 ---------------- */
  function wirePinSheet() {
    var inp = $('#pin-in');
    if (inp) inp.addEventListener('input', function () { this.value = String(this.value || '').replace(/[^0-9]/g, '').slice(0, 4); });
  }

  function wireOnboard() {
    var name = $('#onb-name');
    if (name) name.addEventListener('input', function () {
      var err = $('#onb-err'); if (err) err.hidden = true;
    });
  }

  var installEvt = null;
  function isStandalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    } catch (e) { return false; }
  }
  function showInstallBar(on) {
    var bar = $('#installbar');
    if (!bar) return;
    var off = false;
    try { off = localStorage.getItem(LSI2) === '1'; } catch (e) {}
    bar.hidden = !on || off || isStandalone();
  }
  function doInstall() {
    if (isStandalone()) { toast('이미 앱으로 설치되어 열려 있어요'); return; }
    if (installEvt) {
      try { installEvt.prompt(); } catch (e) {}
      installEvt = null;
      showInstallBar(false);
      return;
    }
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      toast('사파리 하단 [공유] → [홈 화면에 추가]를 눌러 설치하세요');
    } else {
      toast('크롬 우측 상단 [⋮] → [홈 화면에 추가]를 눌러 설치하세요');
    }
  }
  function wireInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installEvt = e;
      showInstallBar(true);
    });
    window.addEventListener('appinstalled', function () { showInstallBar(false); toast('바탕화면에 앱을 설치했어요'); });
    var go = $('#install-go'), x = $('#install-x'), b2 = $('#install-btn2');
    if (go) go.addEventListener('click', doInstall);
    if (b2) b2.addEventListener('click', doInstall);
    if (x) x.addEventListener('click', function () {
      try { localStorage.setItem(LSI2, '1'); } catch (e) {}
      showInstallBar(false);
    });
    /* 설치 프롬프트를 안 주는 브라우저(아이폰·일부 안드로이드)에서는 설정에 안내만 */
    setTimeout(function () { if (!isStandalone() && !installEvt) showInstallBar(false); }, 1200);
  }

  /* 하루 이동 — 달력이 열려 있으면 달력의 달도 같이 따라간다 */
  function stepDay(n) {
    S.date = addDays(S.date, n);
    loadAdmin();
    if (S.cal.open) {
      S.cal.ym = ymOf(S.date);
      loadCalMonth(S.cal.ym);
    }
  }

  /* v3.4: 체험 모드에서 '내 매장 만들기'를 누르면 미리보기를 끄고 온보딩으로 돌아간다 */
  function leavePreview() {
    S.preview = false;
    S.askPaused = false;
    clearInterval(S.poll);
    try { if (window.TRYON && window.TRYON.setPreview) window.TRYON.setPreview(false); } catch (e) {}
    try { localStorage.removeItem(LSO); } catch (e) {}
    try {
      var u = new URLSearchParams(location.search);
      u.delete('preview'); u.delete('owner');
      history.replaceState(null, '', '?' + u.toString());
    } catch (e) {}
    var shell = $('#shell'); if (shell) shell.hidden = true;
    showOnboard();
  }
  window.SALON = { leavePreview: leavePreview };

  /* ------------------------------------------------------------ start */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
