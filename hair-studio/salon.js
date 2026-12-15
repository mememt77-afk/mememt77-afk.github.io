/* ============================================================================
   밤순이 샵 · v2.0 예약관리 (원장님 4탭 + 손님 QR 페이지)
   app.js(AI 시연 엔진) 위에 얹는 UI/예약 레이어.
   - 원장님 페이지: ?owner=<shopId> 또는 기본 경로 → AI 시연 · 오늘 예약 · 추천20 · 고객이력
   - 손님 페이지: ?shop=<shopId> → 간편 회원가입 → 추천 스타일 · AI 미리보기 → 예약 확정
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
  var PAGES = 'https://mememt77-afk.github.io/' + (KIND === 'nail' ? 'nail-studio' : 'hair-studio') + '/';

  var MODE = (qs.get('shop') || qs.get('mode') === 'customer') ? 'customer' : 'admin';

  var LSC = 'salon:cust:' + KIND;           /* 손님 정보 (이 폰) */
  var LSO = 'salon:owner:' + KIND;          /* 원장님 매장 코드 (이 폰) */

  var S = {
    mode: MODE,
    shopId: '',
    shop: {},
    styles: [],
    date: today(),
    data: null,
    me: null,
    rv: { date: today(), time: '', style: null, result: null },
    tab: 'ai',
    poll: null,
    signed: false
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
    t._h = setTimeout(function () { t.hidden = true; }, 2400);
  }
  function dispatch(name, detail) {
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) {}
  }

  /* ------------------------------------------------------------ api */
  function api(path, opt) {
    opt = opt || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opt.headers || {});
    if (S.mode === 'admin') headers['X-Salon-Demo'] = '1';
    if (S.pin) headers['X-Salon-Pin'] = S.pin;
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
  function syncChrome(activeId) {
    var app = $('#app');
    var isAdmin = S.mode === 'admin';
    var engineView = activeId === 'view-home' || activeId === 'view-prepare' || activeId === 'view-result';
    var tabbar = $('#tabbar');
    var bar = $('#reserve-bar');

    /* 원장님 4단 탭: 원장님 모드 + 관리 화면·AI 홈에서 (사진 준비/결과·손님 화면에서는 숨김) */
    var hideTab = activeId === 'view-prepare' || activeId === 'view-result' ||
      activeId === 'view-join' || activeId === 'view-reserve' || activeId === 'view-done';
    if (isAdmin) {
      tabbar.hidden = hideTab;
      app.classList.toggle('has-tabbar', !hideTab);
    } else {
      tabbar.hidden = true;
      app.classList.remove('has-tabbar');
    }
    bar.hidden = activeId !== 'view-reserve';
    $('#role-chip').hidden = !isAdmin;
    if (!engineView) { $('#bottombar').style.display = 'none'; }
  }

  /* ------------------------------------------------ admin tab switching */
  function setTab(name) {
    S.tab = name;
    $$('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    if (name === 'ai') {
      if (window.TRYON) TRYON.home();
      showX('view-home');
      $('#bottombar').style.display = '';
      return;
    }
    if (name === 'today') { showX('view-today'); loadAdmin(); }
    if (name === 'styles') { showX('view-styles'); loadAdmin(); }
    if (name === 'customers') { showX('view-customers'); loadAdmin(); }
  }

  /* ============================================================ BOOT */
  function boot() {
    if (S.mode === 'admin') {
      S.shopId = (qs.get('owner') || localStorage.getItem(LSO) || DEF_SHOP).toLowerCase();
      try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
      wireAdmin();
      wireSheetBase();
      S.signed = true;
      showX('view-home');
      $('#bottombar').style.display = '';
      loadBrand();
      loadAdmin();
      startAdminPoll();
    } else {
      S.shopId = (qs.get('shop') || DEF_SHOP).toLowerCase();
      wireCustomer();
      wireSheetBase();
      $('#btn-settings').hidden = true;
      loadMe();
      loadPublic(true).then(function () {
        if (!S.me) { showX('view-join'); renderJoin(); }
        else { afterJoin(); }
      });
      setInterval(function () {
        if (document.visibilityState === 'visible') loadPublic(false);
      }, 6000);
    }
    $('#role-chip').hidden = S.mode !== 'admin';
    watchGrid();
    document.addEventListener('tryon:view', function (e) {
      syncChrome('view-' + (e.detail && e.detail.view));
    });
  }

  /* ------------------------------------------------------- brand / shop */
  function loadBrand() {
    if (window.TRYON && S.shop && S.shop.name) TRYON.brand(S.shop.name);
  }

  /* ================================================= ADMIN · 데이터 */
  function startAdminPoll() {
    clearInterval(S.poll);
    S.poll = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (S.mode !== 'admin') return;
      if (S.tab === 'today' || S.tab === 'customers' || S.tab === 'styles') loadAdmin(true);
    }, 8000);
  }

  function loadAdmin(silent) {
    return api(S.shopId + '/admin?date=' + S.date).then(function (d) {
      S.data = d;
      S.shop = d.shop || S.shop;
      S.styles = d.styles || [];
      loadBrand();
      renderToday();
      renderStyles();
      renderCustomers();
      var up = (d.summary && d.summary.upcoming) || 0;
      var badge = $('#tab-badge');
      if (badge) { badge.textContent = up; badge.hidden = up === 0; }
      if (!silent) $('#qr-url').textContent = customerUrl();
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
      html += '<div class="empty">아직 예약이 없어요.<br>손님이 QR로 예약하면 이 화면에 바로 뜹니다.</div>';
    }
    live.concat(done).forEach(function (b) {
      html += aptCard(b, next && b.id === next.id, done.indexOf(b) > -1);
    });
    $('#cards').innerHTML = html;

    $$('#cards [data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () { bookingAction(btn.dataset.act, btn.dataset.id); });
    });
  }
  function stat(n, unit, label, dot) {
    return '<div class="stat"><div class="n">' + (n || 0) + '<i>' + unit + '</i></div>' +
      '<div class="l"><u class="' + (dot || '') + '"></u>' + label + '</div></div>';
  }
  function aptCard(b, isNext, isDone) {
    var st = b.status === 'completed' ? '완료' : (b.status === 'noshow' ? '노쇼' : (isNext ? '다음' : '예정'));
    var img = b.aiPreviewImg || styleImg(b.styleId);
    return '<article class="apt' + (isNext ? ' next' : '') + (isDone ? ' done' : '') + '">' +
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

  /* ------------------------------------------------ 추천20 & QR 탭 */
  function customerUrl(id) {
    return PAGES + '?shop=' + (id || S.shopId);
  }
  function adminUrl(id) {
    return PAGES + (id && id !== DEF_SHOP ? '?owner=' + id : '');
  }

  function renderStyles() {
    var list = S.styles || [];
    $('#style-cnt').textContent = list.length + ' / 20 등록됨';
    $('#qr-code-label').textContent = S.shopId;
    $('#qr-url').textContent = customerUrl();
    var inp = $('#shop-code-input');
    if (inp && document.activeElement !== inp) inp.value = S.shopId;

    $('#style-list').innerHTML = list.map(function (s) {
      return '<div class="srow' + (s.hidden ? ' hidden' : '') + '">' +
        '<div class="th">' + (s.img ? '<img src="' + esc(s.img) + '" alt="">' : '') + '</div>' +
        '<div class="info">' +
          '<div class="sn">' + esc(s.name) + ' <u>' + esc(s.cat || '기타') + '</u>' + (s.hidden ? ' <span class="off">숨김</span>' : '') + '</div>' +
          '<div class="sm">' + mins(s.minutes) + ' · <b>' + won(s.price) + '</b></div>' +
        '</div>' +
        '<div class="acts">' +
          '<button data-sact="edit" data-id="' + s.id + '">수정</button>' +
          '<button class="hide" data-sact="hide" data-id="' + s.id + '">' + (s.hidden ? '보이기' : '숨김') + '</button>' +
          '<button class="hide" data-sact="del" data-id="' + s.id + '">삭제</button>' +
        '</div></div>';
    }).join('') || '<div class="empty">추천 스타일이 없어요. [+ 스타일 추가]로 등록해 주세요.</div>';

    $$('#style-list [data-sact]').forEach(function (btn) {
      btn.addEventListener('click', function () { styleAction(btn.dataset.sact, btn.dataset.id); });
    });
    drawQR();
  }

  function drawQR() {
    var cv = $('#qr-canvas');
    if (!cv || typeof qrcode !== 'function') return;
    var url = customerUrl();
    try {
      var q = qrcode(0, 'M');
      q.addData(url);
      q.make();
      var n = q.getModuleCount();
      var cell = 8, quiet = 2;
      var size = (n + quiet * 2) * cell;
      cv.width = size; cv.height = size;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#0A0A0C';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (q.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    } catch (e) { /* QR 실패는 조용히 */ }
  }

  function styleAction(act, id) {
    var st = (S.styles || []).filter(function (s) { return s.id === id; })[0];
    if (act === 'hide' && st) {
      api(S.shopId + '/styles/' + id, { method: 'PATCH', body: { hidden: !st.hidden } })
        .then(function () { toast(st.hidden ? '다시 보이게 했어요' : '손님 화면에서 숨겼어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '바꾸지 못했어요'); });
    }
    if (act === 'del' && st) {
      if (!confirm('"' + st.name + '" 스타일을 삭제할까요?')) return;
      api(S.shopId + '/styles/' + id, { method: 'DELETE' })
        .then(function () { toast('삭제했어요'); loadAdmin(); })
        .catch(function (e) { toast(e.message || '삭제하지 못했어요'); });
    }
    if (act === 'edit' && st) {
      openSheetForm('스타일 수정', [
        { key: 'name', label: '스타일명', value: st.name },
        { key: 'cat', label: '종류', value: st.cat },
        { key: 'minutes', label: '소요시간(분)', type: 'number', value: st.minutes },
        { key: 'price', label: '가격(원)', type: 'number', value: st.price },
        { key: 'img', label: '사진 URL', value: st.img }
      ], function (v) {
        return api(S.shopId + '/styles/' + id, {
          method: 'PATCH',
          body: { name: v.name, cat: v.cat, minutes: +v.minutes, price: +v.price, img: v.img }
        }).then(function () { toast('수정했어요'); closeSheet(); loadAdmin(); })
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
      { key: 'img', label: '사진 URL (선택)', placeholder: 'https://...' }
    ], function (v) {
      return api(S.shopId + '/styles', {
        method: 'POST',
        body: { name: v.name, cat: v.cat, minutes: +v.minutes, price: +v.price, img: v.img }
      }).then(function () { toast('스타일을 추가했어요'); closeSheet(); loadAdmin(); })
        .catch(function (e) { toast(e.message || '추가하지 못했어요'); });
    }, '추가하기');
  }

  function saveShopCode() {
    var v = ($('#shop-code-input').value || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{2,23}$/.test(v)) { toast('영문 소문자·숫자·- 로 3~24자까지 쓸 수 있어요'); return; }
    if (v === S.shopId) { toast('지금 쓰고 있는 코드예요'); return; }
    renameTo(v);
  }
  function renameTo(v) {
    api(S.shopId + '/rename', { method: 'POST', body: { to: v } })
      .then(function (d) {
        S.shopId = d.shopId;
        try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
        history.replaceState(null, '', '?owner=' + S.shopId + '&v=2.0');
        toast('매장 고유 코드를 "' + S.shopId + '"로 바꿨어요');
        loadAdmin();
      })
      .catch(function (e) { toast(e.message || '코드를 바꾸지 못했어요'); });
  }
  function randomCode() {
    var alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    var out = '';
    for (var i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return KIND + '-' + out;
  }
  function newShopCode() {
    if (!confirm('새 고유 코드를 발급할까요?\n지금 손님 링크·QR이 새 코드로 바뀝니다. (예약·고객·스타일은 그대로 따라옵니다)')) return;
    /* 이 기기(IP)에 이미 발급된 코드가 있으면 그 코드를 그대로 씁니다 */
    api('claim', { method: 'POST', body: { kind: KIND } }).then(function (d) {
      if (d.created && d.shopId) renameTo(d.shopId);
      else if (d.shopId && d.shopId !== S.shopId) {
        toast(d.message || '이 기기에는 이미 발급된 코드가 있어요');
        S.shopId = d.shopId;
        try { localStorage.setItem(LSO, S.shopId); } catch (e) {}
        history.replaceState(null, '', '?owner=' + S.shopId + '&v=2.0');
        loadAdmin();
      } else {
        toast('이미 이 기기 전용 코드를 쓰고 있어요 · ' + S.shopId);
      }
    }).catch(function () { renameTo(randomCode()); });
  }

  function saveQR() {
    var cv = $('#qr-canvas');
    if (!cv) return;
    cv.toBlob(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = (S.shopId || KIND) + '-QR.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('QR 이미지를 저장했어요');
    }, 'image/png');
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
        (list.length ? '검색 결과가 없어요.' : '아직 등록된 고객이 없어요.<br>손님이 QR로 들어와 이름·연락처를 남기면 여기에 바로 쌓입니다.') + '</div>';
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

  /* ================================================= CUSTOMER · 손님 */
  function loadMe() {
    try {
      var raw = localStorage.getItem(LSC);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.name && o.phone) S.me = o;
      }
    } catch (e) {}
  }
  function saveMe(c) {
    S.me = { name: c.name, phone: c.phone, joinedAt: c.joinedAt || new Date().toISOString() };
    try { localStorage.setItem(LSC, JSON.stringify(S.me)); } catch (e) {}
  }
  function renderJoin() {
    if (S.shop && S.shop.name) {
      $('#join-title').innerHTML = esc(S.shop.name) + '에<br>오신 걸 환영해요';
      $('#join-eyebrow').textContent = S.shop.name + ' · AI 미리보기';
    }
    if (S.me) { $('#join-name').value = S.me.name || ''; $('#join-phone').value = phoneFmt(S.me.phone || ''); }
  }
  function doJoin() {
    var name = ($('#join-name').value || '').trim();
    var phone = ($('#join-phone').value || '').replace(/[^0-9]/g, '');
    if (name.length < 1) { toast('이름을 입력해 주세요'); $('#join-name').focus(); return; }
    if (phone.length < 9) { toast('휴대폰 번호를 정확히 입력해 주세요'); $('#join-phone').focus(); return; }
    if (!$('#join-consent').checked) { toast('연락처 수집에 동의해 주세요'); return; }
    var btn = $('#btn-join');
    btn.disabled = true; btn.textContent = '등록하고 있어요…';
    api(S.shopId + '/customers', { method: 'POST', body: { name: name, phone: phone, consent: true } })
      .then(function (d) {
        saveMe(d.customer || { name: name, phone: phone });
        toast('반가워요, ' + name + '님');
        afterJoin();
        return loadPublic(true);
      })
      .catch(function (e) { toast(e.message || '등록하지 못했어요'); })
      .then(function () { btn.disabled = false; btn.textContent = '시작하기'; });
  }
  function afterJoin() {
    showX('view-home');
    $('#bottombar').style.display = '';
    renderBadge();
    renderMyBookings();
    $('#tabbar').hidden = true;
  }
  function renderBadge() {
    var wrap = $('#me-badge');
    if (!wrap) return;
    if (!S.me) { wrap.hidden = true; return; }
    wrap.hidden = false;
    wrap.className = 'mebadge';
    wrap.innerHTML = esc(S.me.name) + ' 님 <button id="btn-change-me">변경</button>';
    var b = $('#btn-change-me');
    if (b) b.addEventListener('click', function () {
      try { localStorage.removeItem(LSC); } catch (e) {}
      S.me = null;
      $('#join-name').value = '';
      $('#join-phone').value = '';
      $('#join-consent').checked = false;
      renderJoin();
      showX('view-join');
    });
  }

  function loadPublic(first) {
    return api(S.shopId + '/public?date=' + today()).then(function (d) {
      S.shop = d.shop || S.shop;
      S.styles = d.styles || [];
      applyStyles();
      if (first) renderJoin();
    }).catch(function () { /* 오프라인이면 data.js 기본 스타일 유지 */ });
  }
  function applyStyles() {
    if (!window.TRYON) return;
    var list = (S.styles || []).map(function (s) {
      return { id: s.id, name: s.name, cat: s.cat, img: s.img, price: s.price, minutes: s.minutes };
    });
    var cats = ['전체'];
    list.forEach(function (s) { if (s.cat && cats.indexOf(s.cat) === -1) cats.push(s.cat); });
    if (list.length) {
      var sig = JSON.stringify(list) + '|' + cats.join(',');
      if (sig !== S.styleSig) {   /* 목록이 실제로 바뀔 때만 다시 그린다 */
        S.styleSig = sig;
        TRYON.setStyles(list, cats);
      }
    }
    TRYON.brand(S.shop && S.shop.name);
    renderBadge();
    decorateGrid();
  }
  /* 손님 스타일 카드에 가격·소요시간 배지를 붙인다 */
  function decorateGrid() {
    var grid = $('#grid');
    if (!grid) return;
    $$('.card', grid).forEach(function (c) {
      var st = styleById(c.dataset.id);
      var ph = $('.ph', c);
      if (!st || !ph || $('.pr', ph)) return;
      var tag = document.createElement('span');
      tag.className = 'pr';
      tag.textContent = won(st.price);
      ph.appendChild(tag);
    });
  }
  function watchGrid() {
    var grid = $('#grid');
    if (!grid || !window.MutationObserver) return;
    new MutationObserver(function () { decorateGrid(); }).observe(grid, { childList: true });
  }
  function styleById(id) {
    return S.styles.filter(function (s) { return s.id === id; })[0] || null;
  }

  function renderMyBookings() {
    var sec = $('#my-bookings-sec');
    if (!sec) return;
    if (!S.me) { sec.hidden = true; return; }
    api(S.shopId + '/my?phone=' + S.me.phone).then(function (d) {
      var list = (d.bookings || []).filter(function (b) { return b.status !== 'canceled'; });
      sec.hidden = !list.length;
      if (!list.length) return;
      $('#my-bookings-sub').textContent = list.length + '건';
      $('#my-bookings').innerHTML = list.slice(0, 4).map(function (b) {
        return '<div class="apt">' +
          '<div class="apt-top">' +
            '<div class="tm"><b>' + b.time + '</b><span>' + (b.status === 'completed' ? '완료' : '예정') + '</span></div>' +
            '<div class="who"><div class="nm">' + b.date.replace(/-/g, '.') + ' (' + dayName(b.date) + ') <span class="tag">' + esc(b.name) + '</span></div>' +
            '<div class="st"><b>' + esc(b.styleName || '') + '</b> · ' + mins(b.minutes) + '</div></div>' +
            '<div class="price">' + won(b.price) + '</div>' +
          '</div></div>';
      }).join('');
    }).catch(function () {});
  }

  /* ---- 손님: 예약 화면 ---- */
  function openReserve(style, result) {
    var st = style || (window.TRYON && TRYON.currentStyle()) || null;
    if (!st) { toast('스타일을 먼저 골라 주세요'); return; }
    S.rv.style = st;
    S.rv.result = result || (window.TRYON && TRYON.result()) || null;
    S.rv.date = today();
    S.rv.time = '';

    $('#reserve-eyebrow').textContent = ((S.shop && S.shop.name) || '밤순이 샵') + ' · 예약';
    $('#rv-style').innerHTML = esc(st.name);
    $('#rv-meta').innerHTML = esc(st.cat || '') + ' · ' + mins(st.minutes) + ' · <b>' + won(st.price) + '</b>';
    $('#rv-thumb').src = st.img || '';
    var r = S.rv.result;
    $('#rv-before').src = (r && r.before) || st.img || '';
    $('#rv-after').src = (r && r.after) || st.img || '';
    $('#rv-after-tag').textContent = r ? 'AI 시안' : '추천 시안';

    if (S.me) {
      $('#rv-name').value = S.me.name || '';
      $('#rv-phone').value = phoneFmt(S.me.phone || '');
    }
    renderDayRow();
    showX('view-reserve');
    loadSlots();
  }
  function renderDayRow() {
    var d0 = today();
    $('#day-today-d').textContent = shortDate(d0);
    $('#day-tomorrow-d').textContent = shortDate(addDays(d0, 1));
    $('#day-more-d').textContent = shortDate(addDays(d0, 2));
    $('#day-today').classList.toggle('on', S.rv.date === d0);
    $('#day-tomorrow').classList.toggle('on', S.rv.date === addDays(d0, 1));
    $('#day-more').classList.toggle('on', S.rv.date === addDays(d0, 2));
  }
  function loadSlots() {
    $('#slots').innerHTML = '<div class="empty" style="grid-column:1/-1">시간을 불러오고 있어요…</div>';
    api(S.shopId + '/public?date=' + S.rv.date).then(function (d) {
      var taken = d.bookedTimes || [];
      var shop = d.shop || {};
      var step = shop.step || 30;
      var open = (shop.open || '10:00'), close = (shop.close || '20:00');
      var toM = function (t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); };
      var slots = [];
      for (var m = toM(open); m < toM(close); m += step) {
        slots.push(('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2));
      }
      if (S.rv.date === today()) {
        var now = new Date();
        var nowM = now.getHours() * 60 + now.getMinutes();
        slots = slots.filter(function (t) { return toM(t) > nowM + 30; });
      }
      if (!slots.length) {
        if (S.rv.date === today()) { S.rv.date = addDays(today(), 1); renderDayRow(); return loadSlots(); }
        $('#slots').innerHTML = '<div class="empty" style="grid-column:1/-1">이 날은 남은 시간이 없어요. 다른 날을 골라 주세요.</div>';
        return;
      }
      $('#slots').innerHTML = slots.map(function (t) {
        var isTaken = taken.indexOf(t) > -1;
        return '<button class="slot' + (isTaken ? ' taken' : '') + (S.rv.time === t ? ' on' : '') + '" data-time="' + t + '"' +
          (isTaken ? ' disabled' : '') + '>' + t + '</button>';
      }).join('');
      $$('#slots .slot').forEach(function (b) {
        b.addEventListener('click', function () {
          S.rv.time = b.dataset.time;
          $$('#slots .slot').forEach(function (x) { x.classList.toggle('on', x === b); });
        });
      });
      var free = slots.filter(function (t) { return taken.indexOf(t) === -1; }).length;
      $('#slot-hint').textContent = free + '개 비어 있어요';
    }).catch(function () {
      $('#slots').innerHTML = '<div class="empty" style="grid-column:1/-1">시간표를 불러오지 못했어요</div>';
    });
  }
  function confirmReserve() {
    var st = S.rv.style || (window.TRYON && TRYON.currentStyle());
    if (!st) { toast('스타일을 먼저 골라 주세요'); return; }
    if (!S.rv.time) { toast('시간을 골라 주세요'); return; }
    var name = ($('#rv-name').value || '').trim();
    var phone = ($('#rv-phone').value || '').replace(/[^0-9]/g, '');
    var memo = ($('#rv-memo').value || '').trim();
    if (!name) { toast('고객명을 입력해 주세요'); return; }
    if (phone.length < 9) { toast('연락처를 정확히 입력해 주세요'); return; }

    var btn = $('#btn-reserve-confirm');
    btn.disabled = true; btn.textContent = '예약하는 중…';
    var send = function (thumb) {
      return api(S.shopId + '/bookings', {
        method: 'POST',
        body: {
          name: name, phone: phone, styleId: st.id, styleName: st.name,
          date: S.rv.date, time: S.rv.time, memo: memo, aiPreviewImg: thumb || ''
        }
      }).then(function (d) {
        if (!S.me) saveMe({ name: name, phone: phone });
        showDone(d.booking || { name: name, phone: phone, date: S.rv.date, time: S.rv.time, styleName: st.name, price: st.price, minutes: st.minutes });
        renderMyBookings();
      }).catch(function (e) {
        toast(e.message || '예약하지 못했어요');
        if (e.code === 'SLOT_TAKEN') loadSlots();
      }).then(function () { btn.disabled = false; btn.textContent = '예약 확정하기'; });
    };
    if (S.rv.result && S.rv.result.after) thumbAsync(S.rv.result.after, send);
    else send('');
  }

  function thumbOf(dataURL) { return ''; }
  function thumbAsync(dataURL, cb) {
    try {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas');
          var s = Math.min(1, 180 / Math.max(img.width, img.height));
          c.width = Math.round(img.width * s) || 1; c.height = Math.round(img.height * s) || 1;
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          cb(c.toDataURL('image/jpeg', 0.72));
        } catch (e) { cb(''); }
      };
      img.onerror = function () { cb(''); };
      img.src = dataURL;
    } catch (e) { cb(''); }
  }

  function showDone(b) {
    $('#done-t').textContent = '예약이 확정되었어요';
    $('#done-s').innerHTML = '<b>' + esc(b.name) + ' 님</b> · ' + prettyDate(b.date) + ' ' + b.time;
    $('#done-rows').innerHTML =
      row('매장', (S.shop && S.shop.name) || '밤순이 샵') +
      row('스타일', (b.styleName || '') + (b.minutes ? ' · ' + mins(b.minutes) : '')) +
      row('날짜', prettyDate(b.date) + ' ' + b.time) +
      row('금액', won(b.price));
    showX('view-done');
    $('#done-rows').dataset.sms = smsText(b);
  }
  function row(k, v) { return '<div class="r"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }

  /* ================================================= SHEET */
  function openSheetForm(title, fields, onSubmit, submitLabel) {
    var html = '<div class="grp"><div class="grp-t">' + esc(title) + '</div>';
    fields.forEach(function (f) {
      if (f.type === 'select') {
        html += '<label class="fld"><span>' + esc(f.label) + '</span><select data-f="' + f.key + '">' +
          (f.options || []).map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.t) + '</option>'; }).join('') +
          '</select></label>';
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
    $('#sheet-submit').addEventListener('click', function () {
      var v = {};
      $$('#sheet-form [data-f]').forEach(function (el) { v[el.dataset.f] = el.value; });
      var out = onSubmit(v);
      if (out && out.then) out.then(function () {}).catch(function () {});
    });
    $('#sheet-cancel').addEventListener('click', closeSheet);
  }
  function closeSheet() {
    $('#ovl').hidden = true;
    $('#sheet').hidden = true;
    $('#sheet').classList.remove('form-mode');
    $('#sheet-form').innerHTML = '';
    $('#sheet-title').textContent = '매장 설정';
  }
  function wireSheetBase() {
    var ovl = $('#ovl'), sheet = $('#sheet');
    if (!ovl) return;
    ovl.addEventListener('click', closeSheet);
    $('#sheet-close').addEventListener('click', closeSheet);
    var gear = $('#btn-settings');
    if (gear) gear.addEventListener('click', function () { $('#sheet').classList.remove('form-mode'); $('#sheet-title').textContent = '매장 설정'; });
    /* 설정 시트는 AI 그룹(키·매장명)이 기본 내용이므로, 폼이 없으면 그대로 둔다 */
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
    $('#btn-qr-save').addEventListener('click', saveQR);
    $('#btn-qr-copy').addEventListener('click', function () { copyText(customerUrl(), '손님 링크를 복사했어요'); });
    $('#btn-cust-preview').addEventListener('click', function () { window.open(customerUrl(), '_blank'); });
    $('#btn-code-save').addEventListener('click', saveShopCode);
    $('#btn-code-rand').addEventListener('click', newShopCode);
    $('#cust-search').addEventListener('input', renderCustomers);
    var inp = $('#shop-code-input');
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') saveShopCode(); });
  }

  function wireCustomer() {
    $('#btn-join').addEventListener('click', doJoin);
    $('#join-phone').addEventListener('input', function () {
      var v = this.value.replace(/[^0-9]/g, '').slice(0, 11);
      this.value = phoneFmt(v);
    });
    $('#btn-res-back').addEventListener('click', function () { showX('view-home'); $('#bottombar').style.display = ''; });
    $('#day-today').addEventListener('click', function () { S.rv.date = today(); renderDayRow(); loadSlots(); });
    $('#day-tomorrow').addEventListener('click', function () { S.rv.date = addDays(today(), 1); renderDayRow(); loadSlots(); });
    $('#day-more').addEventListener('click', function () { S.rv.date = addDays(today(), 2); renderDayRow(); loadSlots(); });
    $('#btn-reserve-confirm').addEventListener('click', confirmReserve);
    $('#btn-sms-copy').addEventListener('click', function () { copyText($('#done-rows').dataset.sms || '', '확정 문자 문구를 복사했어요'); });
    $('#btn-done-home').addEventListener('click', function () { TRYON.home(); showX('view-home'); $('#bottombar').style.display = ''; renderMyBookings(); });
    $('#rv-phone').addEventListener('input', function () {
      var v = this.value.replace(/[^0-9]/g, '').slice(0, 11);
      this.value = phoneFmt(v);
    });

    /* 손님: AI 결과에서 바로 예약 */
    document.addEventListener('tryon:result', function (e) {
      if (S.mode !== 'customer') return;
      $('#res-book-wrap').hidden = false;
      $('#btn-res-book').onclick = function () { openReserve(null, e.detail); };
      /* AI 체험 시안을 고객이력에 남긴다 */
      if (!S.me) return;
      var st = TRYON.currentStyle();
      thumbAsync(e.detail.after, function (thumb) {
        api(S.shopId + '/customers/previews', {
          method: 'POST',
          body: { phone: S.me.phone, name: S.me.name, styleId: (st && st.id) || '', styleName: e.detail.name || (st && st.name) || '', img: thumb }
        }).catch(function () {});
      });
    });
    document.addEventListener('tryon:view', function (e) {
      if (S.mode !== 'customer') return;
      if (e.detail.view === 'home') renderMyBookings();
    });

    /* 손님 홈: 선택한 스타일을 바로 예약 */
    var bb = $('#bottombar');
    var book = document.createElement('button');
    book.className = 'mini-btn pink';
    book.id = 'bb-book';
    book.textContent = '바로 예약';
    book.style.marginRight = '6px';
    bb.insertBefore(book, $('#bb-btn'));
    book.addEventListener('click', function () {
      var st = TRYON.currentStyle();
      if (!st) { toast('스타일을 먼저 골라 주세요'); return; }
      openReserve(st, null);
    });
    setInterval(function () {
      var st = TRYON.currentStyle();
      book.style.display = st ? '' : 'none';
    }, 800);
    if (window.TRYON) TRYON.setBottomBar(true, '이 스타일로 AI 체험');
  }

  /* ------------------------------------------------------------ start */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
