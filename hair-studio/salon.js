/* ============================================================================
   밤순이 샵 · v2.3 예약관리 (원장님 전용)
   app.js(AI 시연 엔진) 위에 얹는 예약·고객·스타일 레이어.
   - 하단 4탭: 오늘 예약 → 고객이력 → 추천20 → AI 시연
   - 앱을 열면 오늘 예약이 첫 화면.
   - 손님용 QR·회원가입·예약 화면은 v2.1에서 제거했다. 이 앱은 원장님만 쓴다.
   - v2.2: 추천20에서 폰 사진으로 스타일을 추가하고, 그 샘플이 AI 시연 '우리 매장 샘플'에 자동으로 뜬다.
   - v2.3: 카메라로 촬영할 때 앱 안에서 구도 가이드(헤어 타원·네일 손)를 겹쳐 보여 준다.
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

  var S = {
    shopId: '',
    shop: {},
    styles: [],
    date: today(),
    data: null,
    tab: 'today',
    poll: null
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

  /* ------------------------------------------------------------ api */
  function api(path, opt) {
    opt = opt || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opt.headers || {});
    headers['X-Salon-Demo'] = '1';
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

  /* 하단 탭은 원장님 4탭 화면에서만 보이고, 사진 준비·결과 화면에서는 숨긴다 */
  function syncChrome(activeId) {
    var hideTab = activeId === 'view-prepare' || activeId === 'view-result';
    var tabbar = $('#tabbar');
    if (tabbar) tabbar.hidden = hideTab;
    $('#app').classList.toggle('has-tabbar', !hideTab);
    var map = {
      'view-today': 'today', 'view-customers': 'customers',
      'view-styles': 'styles', 'view-home': 'ai'
    };
    if (!hideTab && map[activeId]) { S.tab = map[activeId]; paintTabs(S.tab); }
  }
  function paintTabs(name) {
    $$('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
  }

  /* ------------------------------------------------ tab switching */
  function setTab(name) {
    S.tab = name;
    paintTabs(name);
    if (name === 'today') { showX('view-today'); loadAdmin(); return; }
    if (name === 'customers') { showX('view-customers'); loadAdmin(); return; }
    if (name === 'styles') { showX('view-styles'); loadAdmin(); return; }
    if (name === 'ai') { showX('view-home'); loadAdmin(true); return; }
  }

  /* ============================================================ BOOT */
  function boot() {
    S.shopId = (qs.get('owner') || localStorage.getItem(LSO) || DEF_SHOP).toLowerCase();
    try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
    wireAdmin();
    wireSheetBase();
    paintTabs('today');
    showX('view-today');
    loadBrand();
    loadAdmin();
    startAdminPoll();
    document.addEventListener('tryon:view', function (e) {
      syncChrome('view-' + (e.detail && e.detail.view));
    });
  }

  /* ------------------------------------------------------- brand / shop */
  function loadBrand() {
    if (window.TRYON && S.shop && S.shop.name) TRYON.brand(S.shop.name);
    var inp = $('#shop-code-input');
    if (inp && document.activeElement !== inp) inp.value = S.shopId;
  }

  /* ================================================= 데이터 */
  /* 화면 아래 목록은 이 기기에서만 바뀌므로, 예약·고객 탭에서만·시트가 닫혀 있을 때만 갱신한다.
     (매번 목록을 다시 그리면 원장님이 버튼을 누리는 순간에 화면이 바뀌어 누르기가 어려워진다) */
  function startAdminPoll() {
    clearInterval(S.poll);
    S.poll = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      var sh = $('#sheet');
      if (sh && !sh.hidden) return;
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
      loadBrand();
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
      if (!silent) toast('서버에 연결하지 못했어요 · ' + (e.message || ''));
    });
  }

  /* ------------------------------------------------ 오늘 예약 탭 */
  function renderToday() {
    var d = S.data || {};
    var sum = d.summary || {};
    var isToday = S.date === today();
    $('#day-label').innerHTML = prettyDate(S.date) + (isToday ? ' <em>오늘</em>' : '');

    $('#stats').innerHTML =
      stat(sum.total, '건', '예약', '') +
      stat(sum.completed, '건', '시술 완료', 'm') +
      stat(sum.upcoming, '건', '예정', '') +
      stat(sum.freeSlots, '타임', '빈 시간', 'g');

    var list = d.bookings || [];
    $('#cnt').textContent = list.length + '건';
    $('#cnt-sub').textContent = '완료 ' + (sum.completed || 0) + ' · 예정 ' + (sum.upcoming || 0);

    var done = list.filter(function (b) { return b.status === 'completed'; });
    var live = list.filter(function (b) { return b.status !== 'completed' && b.status !== 'canceled'; });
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
    live.concat(done).forEach(function (b) {
      html += aptCard(b, next && b.id === next.id, done.indexOf(b) > -1);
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
    return '<div class="stat"><div class="n">' + (n || 0) + '<i>' + unit + '</i></div>' +
      '<div class="l"><u class="' + (dot || '') + '"></u>' + label + '</div></div>';
  }
  function aptCard(b, isNext, isDone) {
    var st = b.status === 'completed' ? '완료' : (b.status === 'noshow' ? '노쇼' : (isNext ? '다음' : '예정'));
    var img = b.aiPreviewImg || styleImg(b.styleId);
    return '<article class="apt' + (isNext ? ' next' : '') + (isDone ? ' done' : '') + '" data-id="' + esc(b.id) + '" tabindex="0" aria-label="' + esc(b.name) + ' ' + esc(b.time) + ' 예약 상세">' +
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
      api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { status: 'completed' } })
        .then(function () { toast('시술 완료로 바꿨어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      return;
    }
    if (act === 'confirm') {
      api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { status: 'confirmed' } })
        .then(function () { toast('예정으로 되돌렸어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
      return;
    }
    if (act === 'move') {
      openSheetForm('예약 변경', [
        { key: 'date', label: '날짜', type: 'date', value: b.date },
        { key: 'time', label: '시간', type: 'time', value: b.time }
      ], function (v) {
        return api(S.shopId + '/bookings/' + id, { method: 'PATCH', body: { date: v.date, time: v.time } })
          .then(function () { toast('예약 시간을 바꿨어요'); closeSheet(); loadAdmin(); })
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
        (cu.lastVisit ? ' · 최근 ' + esc(shortDate(cu.lastVisit)) : '')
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
        (cu && cu.memo ? '<div class="bs-memo-ro">' + esc(cu.memo) + '</div>' : '') +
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
            : '<button class="mini-btn pink" data-bs="done">시술완료</button>') +
          '<button class="mini-btn" data-bs="move">시간 변경</button>' +
          '<button class="mini-btn" data-bs="close">닫기</button>' +
        '</div>' +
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
        var st = act === 'done' ? 'completed' : 'confirmed';
        api(S.shopId + '/bookings/' + b.id, { method: 'PATCH', body: { status: st } })
          .then(function () {
            applyLocal(b.id, { status: st });
            b.status = st;
            toast(st === 'completed' ? '시술 완료로 바꿨어요' : '예정으로 되돌렸어요');
            openBookingSheet(b.id);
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
    $('#style-cnt').textContent = list.length + ' / 20 등록됨';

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
    openSheetForm('스타일 추가', [
      { key: 'name', label: '스타일명', placeholder: '예: 시스루뱅' },
      { key: 'cat', label: '종류', placeholder: '예: 커트' },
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
        S.shopId = d.shopId;
        try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
        history.replaceState(null, '', '?owner=' + S.shopId + '&v=2.3');
        toast('매장 코드를 "' + S.shopId + '"로 바꿨어요');
        loadAdmin();
      })
      .catch(function (e) { toast(e.message || '코드를 바꾸지 못했어요'); });
  }
  function newShopCode() {
    if (!confirm('이 기기 전용 매장 코드를 발급할까요?\n지금 예약·고객·스타일이 새 코드로 그대로 따라옵니다.')) return;
    api('claim', { method: 'POST', body: { kind: KIND } }).then(function (d) {
      if (d.created && d.shopId) renameTo(d.shopId);
      else if (d.shopId && d.shopId !== S.shopId) {
        toast(d.message || '이 기기에는 이미 발급된 코드가 있어요');
        S.shopId = d.shopId;
        try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
        history.replaceState(null, '', '?owner=' + S.shopId + '&v=2.3');
        loadAdmin();
      } else {
        toast('이미 이 기기 전용 코드를 쓰고 있어요 · ' + S.shopId);
      }
    }).catch(function () { toast('코드를 발급하지 못했어요 · 잠시 후 다시 시도해 주세요'); });
  }

  /* ------------------------------------------------ 고객이력 탭 */
  function renderCustomers() {
    var list = (S.data && S.data.customers) || [];
    var q = (($('#cust-search') && $('#cust-search').value) || '').replace(/[^0-9a-zA-Z가-힣]/g, '').toLowerCase();
    var filtered = list.filter(function (c) {
      if (!q) return true;
      return (c.name || '').toLowerCase().indexOf(q) > -1 || String(c.phone || '').indexOf(q) > -1;
    });
    $('#cust-cnt').textContent = '총 ' + list.length + '명';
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
      return '<section class="cust">' +
        '<div class="avatar">' + esc(ini) + '</div>' +
        '<div class="cm">' +
          '<div class="nm">' + esc(c.name) + ' <em>님</em></div>' +
          '<div class="meta">방문 <b>' + (c.visits || 0) + '회</b>' + (c.lastVisit ? ' · 최근 ' + c.lastVisit.replace(/-/g, '.') : ' · 예약 전') + '</div>' +
          '<div class="tags">' +
            (top ? '<span class="p">선호 ' + esc(top.styleName || '') + '</span>' : '') +
            '<span>누적 ' + won(c.totalSpent || 0) + '</span>' +
            '<span>' + esc(phoneFmt(c.phone)) + '</span>' +
          '</div>' +
        '</div>' +
        '<a class="call" href="tel:' + esc(c.phone) + '" aria-label="전화">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 005 5l1.5-2 4 1.5v3a2 2 0 01-2.2 2A16 16 0 014.5 5.7 2 2 0 016.5 3.5z"/></svg>' +
        '</a>' +
        (c.memo ? '<div class="memo"><u>메모</u>' + esc(c.memo) + '</div>' : '') +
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
        S.date = v.date; loadAdmin();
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
    });
  }

  /* ================================================= WIRING */
  function wireAdmin() {
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });
    $('#day-prev').addEventListener('click', function () { S.date = addDays(S.date, -1); loadAdmin(); });
    $('#day-next').addEventListener('click', function () { S.date = addDays(S.date, 1); loadAdmin(); });
    $('#btn-direct').addEventListener('click', directBooking);
    $('#btn-style-add').addEventListener('click', addStyle);
    $('#btn-code-rand').addEventListener('click', newShopCode);
    $('#cust-search').addEventListener('input', renderCustomers);
  }

  /* ------------------------------------------------------------ start */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
