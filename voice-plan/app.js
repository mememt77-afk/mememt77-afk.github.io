/*! 보이스플랜 app.js — 홈 · 말하기 · 달력 · 보내기 · 설정 (5화면 + 하단 탭) */
(function () {
  'use strict';

  var VP = window.VP, X = window.VPX;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS_EV = 'voiceplan.events.v1';
  var LS_SET = 'voiceplan.settings.v1';
  var LS_NOTIFY = 'voiceplan.notify.v1';
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var LS_BANNER = 'voiceplan.bannerHidden';
  var VIEWS = { home: 1, input: 1, calendar: 1, export: 1, settings: 1 };
  var body = document.body;
  var uidSeq = 0;

  /* ── 저장소 ───────────────────────────────────────────── */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function write(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); return true; }
    catch (e) { return false; }
  }
  function loadEvents() {
    var list = read(LS_EV, []);
    if (!Array.isArray(list)) return [];
    return list.filter(function (e) { return e && e.date && e.title; }).map(function (e) {
      return {
        id: String(e.id || genId()), title: String(e.title), date: String(e.date),
        start: e.start || '', end: e.end || '', place: e.place || '',
        tag: VP.TAGS.indexOf(e.tag) >= 0 ? e.tag : '기타',
        remind: [0, 10, 30, 60, 120].indexOf(+e.remind) >= 0 ? +e.remind : 0,
        memo: e.memo || '', done: !!e.done, created: e.created || Date.now()
      };
    });
  }
  function loadSettings() {
    var d = { key: '', model: 'gpt-4o-mini', duration: 60, remind: 0 };
    var s = read(LS_SET, {}) || {};
    return {
      key: typeof s.key === 'string' ? s.key : '',
      model: s.model || d.model,
      duration: [30, 60, 90, 120].indexOf(+s.duration) >= 0 ? +s.duration : d.duration,
      remind: [0, 10, 30, 60].indexOf(+s.remind) >= 0 ? +s.remind : d.remind,
      // 말하면 바로 달력에 저장 — 기본 켜짐. 끄면 카드로 확인한 뒤 저장한다.
      autoSave: s.autoSave === false ? false : true,
      // 브라우저 알림 — 설정에서 직접 켠 사람만 받는다(기본 꺼짐, 권한 팝업 없음)
      push: s.push === true
    };
  }
  function loadNotify() {
    var v = read(LS_NOTIFY, {}) || {};
    return {
      summary: typeof v.summary === 'string' ? v.summary : '',
      sent: (v.sent && typeof v.sent === 'object') ? v.sent : {}
    };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseYmd(s) {
    var p = String(s || '').split('-');
    return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
  }
  function todayYmd() { return ymd(new Date()); }
  function genId() {
    return 'vp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function addMinutes(hhmm, mins) {
    var t = VP.toMins(hhmm);
    if (t == null) return '';
    return VP.fmtTime(Math.min(t + (mins || 60), 23 * 60 + 59));
  }
  function dowOf(dstr) {
    var p = String(dstr || '').split('-');
    if (p.length !== 3) return '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? '' : WEEK[d.getDay()];
  }
  function normDate(v) {
    var s2 = String(v || '').trim().replace(/\s+/g, '');
    var m, y;
    if ((m = /^(\d{4})[.\-\/년]?(\d{1,2})[.\-\/월]?(\d{1,2})일?$/.exec(s2))) {
      y = +m[1];
      var mo = +m[2], da = +m[3];
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        var t = new Date(y, mo - 1, da);
        if (t.getMonth() === mo - 1) return y + '-' + pad2(mo) + '-' + pad2(da);
      }
      return null;
    }
    if (/^\d{8}$/.test(s2)) {
      return normDate(s2.slice(0, 4) + '-' + s2.slice(4, 6) + '-' + s2.slice(6, 8));
    }
    if ((m = /^(\d{1,2})[.\-\/](\d{1,2})$/.exec(s2))) {
      return normDate(new Date().getFullYear() + '-' + pad2(+m[1]) + '-' + pad2(+m[2]));
    }
    if ((m = /^(\d{1,2})월(\d{1,2})일?$/.exec(s2))) {
      return normDate(new Date().getFullYear() + '-' + pad2(+m[1]) + '-' + pad2(+m[2]));
    }
    if (/^\d{4}$/.test(s2)) {
      return normDate(new Date().getFullYear() + '-' + pad2(+s2.slice(0, 2)) + '-' + pad2(+s2.slice(2)));
    }
    return null;
  }
  function normTime(v) {
    var s2 = String(v || '').trim().replace(/\s+/g, '').replace(/시|분/g, ':').replace(/:+$/, '');
    var m, h, mi;
    if ((m = /^(\d{1,2}):(\d{2})$/.exec(s2))) { h = +m[1]; mi = +m[2]; }
    else if ((m = /^(\d{3,4})$/.exec(s2))) {
      if (s2.length === 3) { h = +s2[0]; mi = +s2.slice(1); }
      else { h = +s2.slice(0, 2); mi = +s2.slice(2); }
    } else if ((m = /^(\d{1,2})$/.exec(s2))) { h = +m[1]; mi = 0; }
    else return null;
    if (h > 23 || mi > 59) return null;
    return pad2(h) + ':' + pad2(mi);
  }
  function dtField(kind, f, value, withDow) {
    var icon = kind === 'date'
      ? '<svg viewBox="0 0 16 16" width="14" height="14"><rect x="2.2" y="3.2" width="11.6" height="10.6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M2.2 6.4h11.6M5.4 1.9v2.6M10.6 1.9v2.6" stroke="currentColor" stroke-width="1.2"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6.1" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 4.4V8l2.6 1.7" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
    return '<span class="dt">' +
      '<input type="text" class="dt-text" data-f="' + f + '" data-kind="' + kind + '" inputmode="numeric" autocomplete="off" value="' + esc(value || '') + '" placeholder="' + (kind === 'date' ? '2026-12-14' : '14:00') + '" />' +
      (withDow ? '<span class="dow" data-dow>' + dowOf(value) + '</span>' : '') +
      '<span class="dt-btn" aria-hidden="true">' + icon + '</span>' +
      '<input type="' + kind + '" class="dt-native" tabindex="-1" aria-hidden="true" value="' + esc(value || '') + '" />' +
    '</span>';
  }
  function syncDow(wrap) {
    if (!wrap) return;
    var d = wrap.querySelector('[data-dow]');
    var t = wrap.querySelector('.dt-text');
    if (d && t) d.textContent = dowOf(t.value);
  }
  function sortEvents(list) {
    return list.slice().sort(function (a, b) {
      return (a.date + ' ' + (a.start || '99:99')).localeCompare(b.date + ' ' + (b.start || '99:99'));
    });
  }

  var state = {
    events: loadEvents(),
    settings: loadSettings(),
    drafts: [],
    view: 'home',
    calView: 'month',
    cursor: parseYmd(todayYmd()),
    selected: todayYmd(),
    filter: 'all',
    scope: 'all',
    editId: null,
    openUid: null,
    // 달력에서 ‘+ 일정 추가하기’로 들어올 때의 기준 날짜 (말한 날짜가 없을 때 쓰인다)
    defaultDate: null,
    // 방금 자동 저장한 일정 id — 완료 카드(수정/실행취소)에 쓴다
    justSaved: []
  };
  var NOTIFY = loadNotify();

  /* ── 공통 UI ──────────────────────────────────────────── */
  var toastEl = $('#toast'), toastTimer = null;
  function hideToast() {
    toastEl.classList.remove('show');
    toastEl.innerHTML = '';
  }
  function toast(msg, actionLabel, onAction, ms) {
    toastEl.innerHTML = '';
    var span = document.createElement('span');
    span.textContent = msg;
    toastEl.appendChild(span);
    if (actionLabel) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-act';
      b.textContent = actionLabel;
      b.addEventListener('click', function () {
        hideToast();
        if (onAction) onAction();
      });
      toastEl.appendChild(b);
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms || (actionLabel ? 4200 : 2600));
  }
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    var f = m.querySelector('input:not([type=hidden]),button');
    if (f) setTimeout(function () { try { f.focus(); } catch (e) {} }, 40);
  }
  function closeModal(m) {
    var el = typeof m === 'string' ? $(m) : m;
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-close]');
    if (c) {
      var modal = c.closest('.modal');
      if (modal) closeModal(modal);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') $$('.modal.open').forEach(function (m) { closeModal(m); });
  });

  /* ── 환경 판별 (모바일 · 앱 안 브라우저) ───────────────── */
  var UA = navigator.userAgent || '';
  function isInAppBrowser(ua) {
    ua = ua == null ? UA : ua;
    if (!ua) return false;
    // 카톡·인스타·네이버·페이스북·라인·다음·에브리타임·스냅·틱톡 등 앱 안 브라우저
    if (/KAKAOTALK|KAKAO|NAVER\(|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|Snapchat|TikTok|musical_ly|Twitter/i.test(ua)) return true;
    // 안드로이드 앱 WebView (…; wv) …) — 일반 크롬·삼성 인터넷·사파리 UA에는 이 표시가 없다
    if (/;\s*wv\)/i.test(ua)) return true;
    return false;
  }
  function isMobile() {
    if (/Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini|SamsungBrowser|Mobile/i.test(UA)) return true;
    return /Macintosh/.test(UA) && navigator.maxTouchPoints > 1; // iPadOS 13+
  }
  var IN_APP_FILE_NOTE = '파일이 안 열리면 우측 상단 ⋮ 메뉴 → 다른 브라우저(크롬·사파리)로 열어 주세요';

  function fallbackDownload(blob, name) {
    // a.click() 직후 노드를 지우면 다운로드를 취소하는 브라우저가 있어 15초 뒤에 정리한다
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () {
      try { a.remove(); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 15000);
    return 'saved';
  }

  /* .ics·.csv — 모바일에서는 공유 시트(삼성 캘린더·구글 캘린더·아이폰 캘린더)를 먼저 띄운다.
     공유 시트를 그냥 닫으면 조용히 넘어가고, 공유를 못 쓰는 환경이면 파일 내려받기로 폴백한다. */
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var file = null;
    try { file = new File([blob], name, { type: mime }); } catch (e) { file = null; }
    var data = file ? { files: [file], title: name } : null;
    var canShare = false;
    try {
      canShare = !!(data && isMobile() && navigator.canShare && navigator.share && navigator.canShare(data));
    } catch (e) { canShare = false; }
    if (!canShare) return Promise.resolve(fallbackDownload(blob, name));
    return navigator.share(data).then(
      function () { return 'shared'; },
      function (err) {
        if (err && err.name === 'AbortError') return 'canceled';
        return fallbackDownload(blob, name);
      }
    );
  }

  /* 파일을 보내고 결과에 맞는 안내를 띄운다 */
  function sendFile(name, text, mime, savedMsg, sharedMsg) {
    return download(name, text, mime).then(function (res) {
      if (res === 'shared') toast(sharedMsg || '공유 시트에서 캘린더 앱을 고르면 한 번에 저장됩니다', null, null, 3800);
      else if (res === 'saved') {
        if (isInAppBrowser()) toast(savedMsg + ' · ' + IN_APP_FILE_NOTE, null, null, 8000);
        else toast(savedMsg);
      }
      return res;
    }, function () {
      toast('파일을 만들지 못했습니다 · 브라우저를 새로고침한 뒤 다시 시도해 주세요', null, null, 5000);
      return 'error';
    });
  }

  /* 구글 캘린더 — 모바일 팝업 차단·WebView에서도 열리도록 단계별 폴백 */
  function openExternal(url) {
    // 앱 안 브라우저는 _blank 창이 씹히는 경우가 많아 같은 창으로 바로 넘긴다
    if (isInAppBrowser()) {
      try { window.location.href = url; return true; } catch (e) {}
    }
    var w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) {
      try { w.opener = null; } catch (e) {}
      return true;
    }
    // 팝업이 막혔다 — 같은 제스처 안에서 링크 클릭으로 한 번 더 시도
    var a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () { try { a.remove(); } catch (e) {} }, 0);
    return true;
  }
  function copyText(text, okMsg) {
    function done() { toast(okMsg || '복사했습니다'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('복사하지 못했습니다. 직접 선택해 주세요.'); }
      ta.remove();
    }
  }

  /* ── 화면 이동 ────────────────────────────────────────── */
  function go(view) {
    if (!VIEWS[view]) view = 'home';
    var changed = state.view !== view;
    state.view = view;
    body.setAttribute('data-view', view);
    $$('.screen').forEach(function (s) { s.classList.toggle('is-active', s.id === 'view-' + view); });
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.go === view); });
    $('#btnBack').hidden = view === 'home';
    if (view !== 'input' && state.defaultDate) state.defaultDate = null;
    if (view === 'calendar') { renderCalendar(); renderList(); }
    if (view === 'input') renderBaseDay();
    if (view === 'export') renderScope();
    if (view === 'settings') syncSettingsUi();
    if (!changed || view === 'home') window.scrollTo(0, 0);
    else window.scrollTo({ top: 0, behavior: 'auto' });
    try {
      if (('#/' + view) !== location.hash) history.replaceState(null, '', '#/' + view);
    } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]');
    if (!g) return;
    go(g.dataset.go);
  });
  $('#btnBack').addEventListener('click', function () { go('home'); });
  function viewFromHash() {
    var m = /^#\/?([a-z]+)/.exec(location.hash || '');
    return m && VIEWS[m[1]] ? m[1] : null;
  }
  window.addEventListener('hashchange', function () {
    var v = viewFromHash();
    if (v && v !== state.view) go(v);
  });

  /* ── 입력 ─────────────────────────────────────────────── */
  var inputText = $('#inputText');
  var btnParse = $('#btnParse'), btnAi = $('#btnAiParse');
  var micNote = $('#micNote');

  var EXAMPLES = [
    '내일 오후 2시 신도림 현장 미팅이랑 금요일 오전 10시 30분 자재 발주, 다음 주 월요일 6시 거래처 식사',
    '오늘 4시 강남역 2번 출구에서 신규 거래처 미팅 (카탈로그 챙기기), 내일 11시 견적서 제출, 모레 저녁 7시 팀 회식',
    '오늘 9시 오픈 준비, 11시 자재 발주 전화, 오후 4시 마감 정산, 내일 10시 본사 납품 (송장 출력), 30분 전에 알려줘'
  ];
  $$('.chip-ex').forEach(function (b) {
    b.addEventListener('click', function () {
      inputText.value = EXAMPLES[+b.dataset.ex] || EXAMPLES[0];
      inputText.focus();
      // 예시는 저장하지 않고 카드로만 보여 준다(둘러보기용)
      runParse(false, true);
    });
  });

  var GENERIC_TITLE = /^(미팅|회의|발주|정산|납품|방문|점검|통화|식사|마감|작업|계약|상담|보고)$/;
  function titlesWith(place, title) {
    return !!place && !!title && title.indexOf(place) === 0;
  }
  function findEvent(id) {
    return state.events.filter(function (x) { return x.id === id; })[0] || null;
  }
  function toDraft(e) {
    var title = String(e.title || '').trim();
    var place = String(e.place || '').trim();
    if (place && GENERIC_TITLE.test(title)) title = place + ' ' + title;
    return {
      uid: 'd' + (++uidSeq) + '-' + Date.now().toString(36),
      title: title, date: e.date, start: e.start || '', end: e.end || '',
      place: place, tag: VP.TAGS.indexOf(e.tag) >= 0 ? e.tag : '기타',
      remind: [0, 10, 30, 60, 120].indexOf(+e.remind) >= 0 ? +e.remind : 0,
      memo: e.memo || ''
    };
  }

  /* 날짜를 말하지 않은 일정은 ‘달력에서 + 일정 추가하기’로 들어온 기준 날짜에 담는다.
     (내일·금요일·12월 25일처럼 말한 날짜는 언제나 말한 그 날짜로 계산한다) */
  function applyBaseDate(list) {
    var base = state.defaultDate;
    if (!base) return list;
    return list.map(function (e) {
      if (e.dateSource && e.dateSource !== 'default') return e;
      var c = {};
      for (var k in e) c[k] = e[k];
      c.date = base;
      return c;
    });
  }

  function parseText(text) {
    var res = VP.parse(text, new Date(), {
      defaultMinutes: state.settings.duration,
      defaultRemind: state.settings.remind
    });
    return applyBaseDate(res);
  }

  var lastParsedText = '';

  function runParse(silent, review) {
    var text = inputText.value.trim();
    if (!text) {
      if (!silent) { toast('먼저 말하거나 붙여넣어 주세요'); inputText.focus(); }
      return false;
    }
    lastParsedText = text;
    var res = parseText(text);
    if (!res.length) {
      toast('일정을 찾지 못했습니다. 날짜나 시간을 넣어 다시 말해 주세요');
      return false;
    }
    if (autoSaveOn() && !review) {
      autoSaveParsed(res);
      return true;
    }
    state.drafts = res.map(toDraft);
    state.justSaved = [];
    state.openUid = null;
    renderAll();
    if (!silent) toast(res.length + '건으로 나눴습니다 · 확인하고 저장하세요');
    setTimeout(function () {
      var sec = $('#draftsSection');
      if (sec && sec.getBoundingClientRect().top > window.innerHeight * 0.6) {
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
    return true;
  }

  function autoSaveOn() { return state.settings.autoSave !== false; }

  /* ⚡ 원스톱 저장 — 말한 즉시(또는 Enter) 카드 없이 바로 내 달력에 담는다 */
  function autoSaveParsed(res) {
    var saved = [];
    res.map(toDraft).forEach(function (d) {
      var ev = draftToEvent(d);
      if (!ev) return;
      state.events.push(ev);
      saved.push(ev);
    });
    if (!saved.length) return;
    persist();
    state.drafts = [];
    state.openUid = null;
    state.justSaved = saved.map(function (e) { return e.id; });
    var first = sortEvents(saved)[0];
    state.selected = first.date;
    state.cursor = parseYmd(first.date);
    // 저장한 문장은 비워 둔다 — 같은 말을 다시 저장(중복)하지 않도록
    inputText.value = '';
    lastParsedText = '';
    micInterim.textContent = '';
    micTimerEl.textContent = '00:00';
    micStart = 0;
    paused = false;
    renderAll();
    if (state.view === 'input') micUi('idle', '✓ 내 달력에 자동 저장했습니다 · 이어서 말하려면 마이크를 누르세요');
    btnResume.disabled = true;
    if (saved.length === 1) {
      var s1 = saved[0];
      toast('✅ ' + X.dateLabel(s1.date) + ' ' + (s1.start ? s1.start + ' ' : '') + s1.title + ' 자동 저장됨', '달력에서 보기', showSavedInCalendar);
    } else {
      toast('✅ ' + saved.length + '건 · ' + X.dateLabel(first.date) + '부터 자동 저장됨', '달력에서 보기', showSavedInCalendar);
    }
    setTimeout(function () {
      var sec = $('#savedSection');
      if (sec && !sec.hidden && sec.getBoundingClientRect().top > window.innerHeight * 0.55) {
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }

  function showSavedInCalendar() {
    var ev = state.events.filter(function (e) { return state.justSaved.indexOf(e.id) >= 0; })[0];
    if (ev) { state.selected = ev.date; state.cursor = parseYmd(ev.date); }
    go('calendar');
    renderCalendar();
    renderList();
  }

  btnParse.addEventListener('click', function () { runParse(); });
  inputText.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.shiftKey) return; // Shift+Enter 는 줄바꿈
    e.preventDefault();
    runParse();
  });

  /* ── 음성 인식 ────────────────────────────────────────── */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, want = false, listening = false, micTimer = null, micStart = 0, paused = false, parseGuard = false;
  var btnMic = $('#btnMic'), micLabel = $('#micLabel'), micStatus = $('#micStatus'),
    micTimerEl = $('#micTimer'), micInterim = $('#micInterim'), btnResume = $('#btnResume'), btnClear = $('#btnClear');

  function micUi(mode, msg) {
    btnMic.classList.toggle('is-live', mode === 'live');
    btnMic.setAttribute('aria-pressed', mode === 'live' ? 'true' : 'false');
    micLabel.textContent = mode === 'live' ? '듣는 중' : (paused ? '계속' : '눌러서 말하기');
    if (msg) micStatus.textContent = msg;
    btnResume.disabled = !(SR && !listening && paused);
  }
  function startTimer() {
    micStart = micStart || Date.now();
    clearInterval(micTimer);
    micTimer = setInterval(function () {
      var s = Math.floor((Date.now() - micStart) / 1000);
      micTimerEl.textContent = pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
    }, 500);
  }
  function stopTimer() { clearInterval(micTimer); micTimer = null; }

  function ensureRec() {
    if (rec || !SR) return rec;
    rec = new SR();
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = function () {
      listening = true;
      micUi('live', '듣고 있습니다 · 말이 끝나면 글로 남습니다');
      startTimer();
    };
    rec.onresult = function (ev) {
      var finals = '', interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (!r || !r[0]) continue;
        if (r.isFinal) finals += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (finals) {
        var t = inputText.value;
        var needSpace = t && !/\s$/.test(t);
        inputText.value = (t + (needSpace ? ' ' : '') + finals).replace(/\s+/g, ' ').replace(/^\s/, '');
        inputText.scrollTop = inputText.scrollHeight;
        paused = false;
      }
      micInterim.textContent = interim ? '… ' + interim : '';
    };
    rec.onerror = function (ev) {
      var code = ev.error || '';
      if (code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        want = false; listening = false; stopTimer();
        micUi('idle', '마이크 권한이 거부되었습니다 · 주소창의 자물쇠에서 마이크를 허용해 주세요');
        micNote.hidden = false;
        micNote.textContent = '마이크 권한이 필요합니다. 크롬·사파리에서 주소창의 자물쇠 → 마이크 허용으로 바꾼 뒤 다시 시도해 주세요.';
        return;
      }
      if (code === 'no-speech') {
        micStatus.textContent = '소리가 들리지 않았습니다 · 마이크에 가까이 대고 다시 말해 주세요';
        return;
      }
      want = false; listening = false; stopTimer();
      micUi('idle', code === 'network'
        ? '음성 인식 서버에 연결하지 못했습니다 · 텍스트로 붙여넣어 주세요'
        : '음성 인식 오류(' + code + ') · 텍스트로 붙여넣어 주세요');
    };
    rec.onend = function () {
      listening = false;
      micInterim.textContent = '';
      if (want) {
        setTimeout(function () {
          if (!want) return;
          try { rec.start(); } catch (e) { /* already running */ }
        }, 260);
      } else {
        stopTimer();
        paused = inputText.value.trim().length > 0;
        micUi('idle', paused
          ? '일시정지했습니다 · 이어 말하기를 누르면 계속합니다'
          : '마이크를 누르고 말하세요');
        btnResume.disabled = !(SR && paused);
        maybeAutoParse();
      }
    };
    return rec;
  }

  /* 말이 끝나면(또는 정지 버튼) 자동으로 분석 — 자동 저장이 켜져 있으면 곷바로 달력에 담는다 */
  function maybeAutoParse() {
    if (parseGuard) return;
    var t = inputText.value.trim();
    if (!t || t === lastParsedText) return;
    if (state.view !== 'input') return;
    setTimeout(function () {
      if (parseGuard) return;
      if (inputText.value.trim() !== t) return;
      runParse(true);
    }, 240);
  }

  function startMic() {
    if (!SR) {
      micNote.hidden = false;
      micNote.textContent = '이 브라우저는 음성 인식을 지원하지 않습니다. 크롬·사파리에서 열거나 텍스트로 붙여넣어 주세요.';
      return;
    }
    paused = false;
    want = true;
    micStart = Date.now();
    micTimerEl.textContent = '00:00';
    micStatus.textContent = '마이크를 준비하고 있습니다…';
    ensureRec();
    try { rec.start(); }
    catch (e) { /* 이미 시작됨 */ }
  }
  function stopMic() {
    want = false;
    if (rec) { try { rec.stop(); } catch (e) {} }
    listening = false;
    stopTimer();
    paused = inputText.value.trim().length > 0;
    micUi('idle', paused ? '일시정지했습니다 · 이어 말하기를 누르면 계속합니다' : '마이크를 누르고 말하세요');
    btnResume.disabled = !(SR && paused);
  }
  btnMic.addEventListener('click', function () {
    if (listening) stopMic(); else startMic();
  });
  btnResume.addEventListener('click', function () {
    if (listening) return;
    startMic();
  });
  btnClear.addEventListener('click', function () {
    parseGuard = true;
    setTimeout(function () { parseGuard = false; }, 500);
    want = false;
    if (rec) { try { rec.abort(); } catch (e) {} }
    listening = false; paused = false;
    stopTimer();
    inputText.value = '';
    micInterim.textContent = '';
    micTimerEl.textContent = '00:00';
    micStart = 0;
    micUi('idle', '마이크를 누르고 말하세요');
    btnResume.disabled = true;
    inputText.focus();
  });

  (function micSupportNote() {
    if (!SR) {
      micNote.hidden = false;
      micNote.textContent = '이 브라우저는 음성 인식을 지원하지 않습니다. 크롬·사파리에서 열거나, 텍스트로 붙여넣어 주세요.';
    } else if (!window.isSecureContext) {
      micNote.hidden = false;
      micNote.textContent = '마이크는 https 주소에서만 켜집니다. 지금은 텍스트 입력을 써 주세요.';
    }
  })();

  /* ── 인앱 브라우저 안내 ───────────────────────────────── */
  (function inAppBanner() {
    var banner = $('#inappBanner');
    if (!isInAppBrowser()) return;
    var hidden = false;
    try { hidden = sessionStorage.getItem(LS_BANNER) === '1'; } catch (e) {}
    if (!hidden) banner.hidden = false;
    $('#btnCloseBanner').addEventListener('click', function () {
      banner.hidden = true;
      try { sessionStorage.setItem(LS_BANNER, '1'); } catch (e) {}
    });
    $('#btnCopyUrl').addEventListener('click', function () {
      copyText(location.href, '주소를 복사했습니다 · 크롬·사파리에 붙여넣어 열어 주세요');
    });
  })();

  /* ── 초안 카드 ───────────────────────────────────────── */
  var draftList = $('#draftList'), draftEmpty = $('#draftEmpty');
  var saveAllBtn = $('#btnSaveAll'), draftCount = $('#draftCount');

  function remindOptions(cur) {
    var opts = [[0, '없음'], [10, '10분 전'], [30, '30분 전'], [60, '1시간 전'], [120, '2시간 전']];
    return opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (+cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }
  function draftMeta(d) {
    var dl = X.dateLabel(d.date);
    var tm = d.start ? d.start + (d.end ? '–' + d.end : '') : '시간 미정';
    return dl + ' · ' + tm;
  }
  function draftSub(d) {
    var out = [];
    if (d.place && !titlesWith(d.place, d.title)) out.push(d.place);
    if (+d.remind) out.push('알림 ' + (X.REMIND_LABEL[d.remind] || d.remind + '분 전'));
    if (d.memo) out.push(d.memo);
    return out.join(' · ');
  }

  function renderDrafts() {
    var has = state.drafts.length > 0;
    // 방금 저장한 카드가 있으면 빈 카드 안내는 겹치므로 숨긴다
    draftEmpty.hidden = has || state.justSaved.length > 0;
    if (!has) {
      var ico = draftEmpty.querySelector('.empty-ico');
      var ttl = draftEmpty.querySelector('.empty-ttl');
      var sub = draftEmpty.querySelector('.empty-sub');
      if (ico) ico.textContent = '📝';
      if (ttl) ttl.textContent = '아직 정리한 일정이 없습니다.';
      if (sub) sub.textContent = '위에서 말하거나 예시를 누르면 이 자리에 카드로 나뉩니다.';
    }
    saveAllBtn.hidden = !has;
    draftCount.textContent = state.drafts.length;
    draftList.innerHTML = state.drafts.map(function (d, i) {
      var open = state.openUid === d.uid;
      return '<article class="dcard" data-uid="' + esc(d.uid) + '" data-i="' + i + '">' +
        '<div class="dc-top">' +
          '<span class="tag tag-' + esc(d.tag) + '">' + esc(d.tag) + '</span>' +
          '<span class="dc-no">' + pad2(i + 1) + '</span>' +
          '<button type="button" class="dc-edit-btn" data-act="edit" aria-expanded="' + (open ? 'true' : 'false') + '">' + (open ? '접기' : '수정') + '</button>' +
          '<button type="button" class="dc-x" data-act="drop" aria-label="이 카드 삭제">✕</button>' +
        '</div>' +
        '<h3 class="dc-title" data-el="title">' + esc(d.title || '제목 없음') + '</h3>' +
        '<p class="dc-meta" data-el="meta"><b>' + esc(draftMeta(d)) + '</b></p>' +
        '<p class="dc-sub" data-el="sub">' + esc(draftSub(d) || '장소·알림 없음') + '</p>' +
        '<div class="dc-acts">' +
          '<button type="button" class="btn btn-primary btn-sm" data-act="save">달력에 저장</button>' +
          '<button type="button" class="btn btn-line btn-sm" data-act="ics">폰 캘린더 넣기</button>' +
        '</div>' +
        '<div class="dc-edit" data-edit' + (open ? '' : ' hidden') + '>' +
          '<div class="tag-pick" role="group" aria-label="태그">' +
            VP.TAGS.map(function (t) {
              return '<button type="button" data-tag="' + t + '" class="' + (d.tag === t ? 'on' : '') + '">' + t + '</button>';
            }).join('') +
          '</div>' +
          '<label class="field field-title"><span>제목</span>' +
            '<input type="text" data-f="title" value="' + esc(d.title) + '" placeholder="제목" /></label>' +
          '<div class="field-row">' +
            '<label class="field field-date"><span>날짜</span>' + dtField('date', 'date', d.date, true) + '</label>' +
            '<label class="field"><span>시작</span>' + dtField('time', 'start', d.start, false) + '</label>' +
            '<label class="field"><span>종료</span>' + dtField('time', 'end', d.end, false) + '</label>' +
          '</div>' +
          '<div class="field-row two">' +
            '<label class="field"><span>장소</span><input type="text" data-f="place" value="' + esc(d.place) + '" placeholder="예) 신도림 현장" /></label>' +
            '<label class="field"><span>알림</span><select data-f="remind">' + remindOptions(d.remind) + '</select></label>' +
          '</div>' +
          '<label class="field"><span>메모</span><textarea data-f="memo" rows="2" placeholder="참고할 내용이 있으면 적어 두세요">' + esc(d.memo) + '</textarea></label>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function updateSummary(card, d) {
    if (!card) return;
    var t = card.querySelector('[data-el="title"]');
    var m = card.querySelector('[data-el="meta"]');
    var s = card.querySelector('[data-el="sub"]');
    if (t) t.textContent = d.title || '제목 없음';
    if (m) m.innerHTML = '<b>' + esc(draftMeta(d)) + '</b>';
    if (s) s.textContent = draftSub(d) || '장소·알림 없음';
    var tag = card.querySelector('.dc-top .tag');
    if (tag) { tag.className = 'tag tag-' + d.tag; tag.textContent = d.tag; }
  }

  document.addEventListener('change', function (e) {
    var n = e.target.closest && e.target.closest('.dt-native');
    if (n) {
      var w = n.closest('.dt');
      var t = w && w.querySelector('.dt-text');
      if (t) {
        t.value = n.value;
        t.dispatchEvent(new Event('input', { bubbles: true }));
        syncDow(w);
      }
      return;
    }
    var tx = e.target.closest && e.target.closest('.dt-text');
    if (!tx) return;
    var kind = tx.dataset.kind || (tx.id === 'eDate' ? 'date' : 'time');
    var val = kind === 'date' ? normDate(tx.value) : normTime(tx.value);
    if (val) {
      tx.value = val;
      tx.classList.remove('bad');
      tx.dataset.last = val;
      var nv = tx.closest('.dt').querySelector('.dt-native');
      if (nv) nv.value = val;
    } else if (tx.value.trim() !== '') {
      tx.value = tx.dataset.last || '';
      tx.classList.add('bad');
      toast(kind === 'date'
        ? '날짜 형식을 알아보지 못했습니다 · 예) 2026-12-18'
        : '시간 형식을 알아보지 못했습니다 · 예) 14:00');
      setTimeout(function () { tx.classList.remove('bad'); }, 1200);
    }
    tx.dispatchEvent(new Event('input', { bubbles: true }));
    syncDow(tx.closest('.dt'));
  });

  draftList.addEventListener('input', function (e) {
    var card = e.target.closest('.dcard');
    var f = e.target.dataset.f;
    if (!card || !f) return;
    var d = state.drafts[+card.dataset.i];
    if (!d) return;
    if (f === 'start') {
      var prevStart = d.start, prevEnd = d.end;
      d.start = e.target.value;
      var dur = 0;
      if (prevStart && prevEnd) dur = VP.toMins(prevEnd) - VP.toMins(prevStart);
      if (!(dur > 0)) dur = state.settings.duration;
      if (d.start) {
        d.end = addMinutes(d.start, dur);
        var endInput = card.querySelector('[data-f="end"]');
        if (endInput) endInput.value = d.end;
      }
      updateSummary(card, d);
      return;
    }
    d[f] = f === 'remind' ? +e.target.value : e.target.value;
    updateSummary(card, d);
  });

  draftList.addEventListener('click', function (e) {
    var card = e.target.closest('.dcard');
    if (!card) return;
    var i = +card.dataset.i, d = state.drafts[i];
    if (!d) return;
    if (e.target.dataset.tag) {
      d.tag = e.target.dataset.tag;
      $$('.tag-pick button', card).forEach(function (b) {
        b.classList.toggle('on', b.dataset.tag === d.tag);
      });
      updateSummary(card, d);
      return;
    }
    var act = e.target.dataset.act;
    if (act === 'drop') {
      state.drafts.splice(i, 1);
      if (state.openUid === d.uid) state.openUid = null;
      renderDrafts();
    } else if (act === 'save') {
      saveDraft(i);
    } else if (act === 'ics') {
      var ev = draftToEvent(d);
      if (!ev) { toast('날짜를 먼저 확인해 주세요 (예: 2026-12-18)'); return; }
      sendFile(X.icsName([ev]), X.buildICS([ev]), 'text/calendar',
        '폰 캘린더 파일을 내려받았습니다 · 파일을 눌러 추가하세요',
        '공유 시트에서 캘린더 앱을 고르면 바로 저장됩니다');
    } else if (act === 'edit') {
      var open = state.openUid === d.uid;
      state.openUid = open ? null : d.uid;
      renderDrafts();
      if (!open) {
        var box = draftList.querySelector('.dcard[data-uid="' + d.uid + '"] .dc-edit');
        if (box) {
          var inp = box.querySelector('input[data-f="title"]');
          if (inp) { try { inp.focus({ preventScroll: true }); } catch (err) {} }
          box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }
  });

  function draftToEvent(d) {
    var date = normDate(d.date);
    if (!date) return null; // 날짜가 이상하면 오늘로 덮지 않고 사용자에게 되묻는다
    var start = d.start ? normTime(d.start) : '';
    var end = d.end ? normTime(d.end) : '';
    if (start && !end) end = addMinutes(start, state.settings.duration);
    if (start && end && VP.toMins(end) <= VP.toMins(start)) end = addMinutes(start, state.settings.duration);
    return {
      id: genId(),
      title: (d.title || '').trim() || '일정',
      date: date, start: start || '', end: end || '',
      place: (d.place || '').trim(),
      tag: VP.TAGS.indexOf(d.tag) >= 0 ? d.tag : '기타',
      remind: +d.remind || 0,
      memo: (d.memo || '').trim(),
      done: false,
      created: Date.now()
    };
  }

  function saveDraft(i) {
    var d = state.drafts[i];
    if (!d) return false;
    var ev = draftToEvent(d);
    if (!ev) { badDateToast(d); return false; }
    state.events.push(ev);
    persist();
    state.drafts.splice(i, 1);
    if (state.openUid === d.uid) state.openUid = null;
    state.selected = ev.date;
    state.cursor = parseYmd(ev.date);
    renderAll();
    toast('내 달력에 저장됨 · ' + X.dateLabel(ev.date), '달력에서 보기', function () {
      go('calendar');
      renderCalendar();
      renderList();
    });
    return true;
  }

  function badDateToast(d) {
    state.openUid = d.uid;
    renderDrafts();
    var card = draftList.querySelector('.dcard[data-uid="' + d.uid + '"]');
    if (card) {
      var inp = card.querySelector('[data-f="date"]');
      if (inp) { try { inp.focus({ preventScroll: false }); } catch (e) {} }
    }
    toast('날짜를 확인해 주세요 · ‘' + (d.title || '일정') + '’ (예: 2026-12-18)');
  }

  saveAllBtn.addEventListener('click', function () {
    var n = state.drafts.length;
    if (!n) return;
    var bad = state.drafts.filter(function (d) { return !normDate(d.date); })[0];
    if (bad) { badDateToast(bad); return; }
    var first = state.drafts[0];
    var firstDate = normDate(first.date);
    for (var i = state.drafts.length - 1; i >= 0; i--) {
      var d = state.drafts[i];
      if (!d) continue;
      var ev = draftToEvent(d);
      if (ev) state.events.push(ev);
    }
    state.drafts = [];
    state.openUid = null;
    persist();
    state.selected = firstDate;
    state.cursor = parseYmd(firstDate);
    renderAll();
    toast('내 달력에 ' + n + '건 저장됨', '달력에서 보기', function () {
      go('calendar');
      renderCalendar();
      renderList();
    });
  });

  $('#btnAddManual').addEventListener('click', function () {
    var d = toDraft({
      title: '', date: state.defaultDate || todayYmd(), start: '', end: '',
      place: '', tag: '업무', remind: state.settings.remind, memo: ''
    });
    state.drafts.unshift(d);
    state.openUid = d.uid;
    renderDrafts();
    var first = draftList.querySelector('.dcard input[data-f="title"]');
    if (first) first.focus();
  });

  /* ── ⚡ 자동 저장 토글 · 기준 날짜 · 저장 완료 카드 ──────────── */
  var autoSaveToggle = $('#autoSaveToggle');
  function syncAutoSaveUi() {
    var on = autoSaveOn();
    if (autoSaveToggle) autoSaveToggle.checked = on;
    var set = $('#setAutoSave');
    if (set) set.checked = on;
    body.classList.toggle('is-autosave', on);
    var btn = $('#btnSaveAll');
    if (btn) btn.textContent = '모두 달력에 저장';
  }
  function setAutoSave(on) {
    state.settings.autoSave = !!on;
    write(LS_SET, state.settings);
    syncAutoSaveUi();
    toast(state.settings.autoSave
      ? '⚡ 말하면 바로 달력에 저장합니다'
      : '확인 후 저장합니다 · 정리한 뒤 [달력에 저장]을 누르세요');
  }
  if (autoSaveToggle) {
    autoSaveToggle.addEventListener('change', function () { setAutoSave(this.checked); });
  }
  var setAutoSaveEl = $('#setAutoSave');
  if (setAutoSaveEl) setAutoSaveEl.addEventListener('change', function () { setAutoSave(this.checked); });

  function renderBaseDay() {
    var bar = $('#baseDayBar');
    if (!bar) return;
    var base = state.defaultDate;
    bar.hidden = !base;
    if (base) $('#baseDayLabel').textContent = X.dateLabel(base);
  }
  $('#btnAddFromCal').addEventListener('click', function () {
    state.defaultDate = state.selected || todayYmd();
    go('input');
    renderBaseDay();
    setTimeout(function () { try { inputText.focus(); } catch (e) {} }, 120);
  });
  var btnBaseReset = $('#btnBaseReset');
  if (btnBaseReset) btnBaseReset.addEventListener('click', function () {
    state.defaultDate = null;
    renderBaseDay();
    toast('오늘 날짜로 정리합니다');
  });

  var savedSection = $('#savedSection'), savedList = $('#savedList');
  function renderSaved() {
    if (!savedSection) return;
    var list = state.justSaved.map(findEvent).filter(Boolean);
    state.justSaved = list.map(function (e) { return e.id; });
    savedSection.hidden = !list.length;
    if (!list.length) { savedList.innerHTML = ''; return; }
    $('#savedCount').textContent = list.length;
    savedList.innerHTML = list.map(function (e) {
      var when = X.dateLabel(e.date) + ' · ' + (e.start ? (e.start + (e.end ? '–' + e.end : '')) : '시간 미정');
      var sub = [];
      if (e.place && !titlesWith(e.place, e.title)) sub.push(e.place);
      if (+e.remind) sub.push('알림 ' + (X.REMIND_LABEL[e.remind] || e.remind + '분 전'));
      return '<article class="scard" data-id="' + esc(e.id) + '">' +
        '<div class="sc-top">' +
          '<span class="sc-ok" aria-hidden="true">✓</span>' +
          '<span class="tag tag-' + esc(e.tag) + '">' + esc(e.tag) + '</span>' +
          '<span class="sc-when">' + esc(when) + '</span>' +
        '</div>' +
        '<h3 class="sc-title">' + esc(e.title) + '</h3>' +
        (sub.length ? '<p class="sc-sub">' + esc(sub.join(' · ')) + '</p>' : '') +
        '<div class="sc-acts">' +
          '<button type="button" data-act="view">달력에서 보기</button>' +
          '<button type="button" data-act="edit">수정</button>' +
          '<button type="button" data-act="undo" class="a-undo">실행취소</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }
  if (savedList) {
    savedList.addEventListener('click', function (e) {
      var card = e.target.closest('.scard');
      if (!card) return;
      var ev = findEvent(card.dataset.id);
      if (!ev) return;
      var act = e.target.dataset.act;
      if (act === 'edit') openEdit(ev);
      else if (act === 'view') { state.selected = ev.date; state.cursor = parseYmd(ev.date); go('calendar'); renderCalendar(); renderList(); }
      else if (act === 'undo') undoSaved(ev);
    });
  }
  var btnSavedClose = $('#btnSavedClose');
  if (btnSavedClose) btnSavedClose.addEventListener('click', function () {
    state.justSaved = [];
    renderSaved();
  });

  function undoSaved(ev) {
    state.events = state.events.filter(function (x) { return x.id !== ev.id; });
    state.justSaved = state.justSaved.filter(function (id) { return id !== ev.id; });
    var d = toDraft(ev);
    state.drafts.unshift(d);
    state.openUid = d.uid;
    persist();
    renderAll();
    toast('자동 저장을 취소했습니다 · 카드로 돌려놓았으니 고쳐서 다시 저장하세요');
  }

  /* ── 달력 ─────────────────────────────────────────────── */
  var calGrid = $('#calGrid'), calLabel = $('#calLabel');
  function eventsByDate() {
    var map = {};
    state.events.forEach(function (e) {
      (map[e.date] = map[e.date] || []).push(e);
    });
    Object.keys(map).forEach(function (k) { map[k] = sortEvents(map[k]); });
    return map;
  }

  function renderCalendar() {
    var y = state.cursor.getFullYear(), m = state.cursor.getMonth();
    calLabel.textContent = y + '년 ' + (m + 1) + '월';
    var map = eventsByDate();
    var today = todayYmd();
    var first = new Date(y, m, 1);
    var offset = (first.getDay() + 6) % 7;
    var days = new Date(y, m + 1, 0).getDate();
    var prevDays = new Date(y, m, 0).getDate();
    var cells = [];
    for (var i = offset; i > 0; i--) {
      cells.push({ out: true, d: prevDays - i + 1, date: ymd(new Date(y, m - 1, prevDays - i + 1)) });
    }
    for (var d = 1; d <= days; d++) cells.push({ out: false, d: d, date: ymd(new Date(y, m, d)) });
    var next = 1;
    while (cells.length % 7) cells.push({ out: true, d: next, date: ymd(new Date(y, m + 1, next++)) });

    calGrid.innerHTML = cells.map(function (c) {
      if (c.out) return '<div class="cal-cell is-out" aria-hidden="true"><span class="cal-d">' + c.d + '</span></div>';
      var list = map[c.date] || [];
      var cls = 'cal-cell';
      if (c.date === today) cls += ' is-today';
      if (c.date === state.selected) cls += ' is-sel';
      if (list.length && list.every(function (e) { return e.done; })) cls += ' is-done';
      var label = (m + 1) + '월 ' + c.d + '일 ' + WEEK[new Date(y, m, c.d).getDay()] + '요일';
      label += list.length ? ', 일정 ' + list.length + '건' : ', 일정 없음';
      var dots = '<span class="cal-dots">' + list.slice(0, 4).map(function (e) {
        return '<i data-tag="' + esc(e.tag) + '"></i>';
      }).join('') + '</span>';
      return '<button type="button" class="' + cls + '" data-date="' + c.date + '" role="gridcell" aria-label="' + esc(label) + '">' +
        '<span class="cal-d">' + c.d + '</span>' + dots + '</button>';
    }).join('');
  }

  calGrid.addEventListener('click', function (e) {
    var cell = e.target.closest('.cal-cell[data-date]');
    if (!cell) return;
    state.selected = cell.dataset.date;
    if (state.calView !== 'month') setCalView('month');
    renderCalendar();
    renderList();
    if (state.scope === 'day') renderScope();
  });

  $('#btnPrevMonth').addEventListener('click', function () { shiftMonth(-1); });
  $('#btnNextMonth').addEventListener('click', function () { shiftMonth(1); });
  $('#btnToday').addEventListener('click', function () {
    state.cursor = parseYmd(todayYmd());
    state.selected = todayYmd();
    renderCalendar();
    renderList();
  });
  function shiftMonth(n) {
    var d = new Date(state.cursor.getFullYear(), state.cursor.getMonth() + n, 1);
    state.cursor = d;
    var sameMonth = parseYmd(state.selected).getMonth() === d.getMonth() &&
      parseYmd(state.selected).getFullYear() === d.getFullYear();
    if (!sameMonth) state.selected = ymd(d);
    renderCalendar();
    renderList();
  }

  function setCalView(v) {
    state.calView = v;
    $$('.view-tabs button').forEach(function (b) {
      var on = b.dataset.view === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#monthWrap').hidden = v !== 'month';
    $('#filterRow').hidden = v !== 'list';
    renderList();
  }
  $$('.view-tabs button').forEach(function (b) {
    b.addEventListener('click', function () { setCalView(b.dataset.view); });
  });
  $$('.chip[data-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.filter = b.dataset.filter;
      $$('.chip[data-filter]').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderList();
    });
  });

  /* ── 목록 ─────────────────────────────────────────────── */
  var eventList = $('#eventList'), eventEmpty = $('#eventEmpty');
  var listTitle = $('#listTitle'), listCount = $('#listCount');

  function visibleEvents() {
    if (state.calView === 'list') {
      var t = todayYmd();
      return sortEvents(state.events.filter(function (e) {
        if (state.filter === 'done') return e.done;
        if (state.filter === 'upcoming') return !e.done && e.date >= t;
        return true;
      }));
    }
    return sortEvents(state.events.filter(function (e) { return e.date === state.selected; }));
  }

  function rowHtml(e, withDate) {
    var time = e.start ? (e.start + (e.end ? '–' + e.end : '')) : '시간 미정';
    var sub = [];
    if (withDate) sub.push('<span>' + X.shortDate(e.date) + '</span>');
    if (e.tag) sub.push('<span class="tag tag-' + esc(e.tag) + '">' + esc(e.tag) + '</span>');
    if (e.place && !titlesWith(e.place, e.title)) sub.push('<span>' + esc(e.place) + '</span>');
    if (+e.remind) sub.push('<span>알림 ' + (X.REMIND_LABEL[e.remind] || e.remind + '분 전') + '</span>');
    if (e.memo) sub.push('<span>' + esc(e.memo) + '</span>');
    return '<div class="ev' + (e.done ? ' is-done' : '') + '" data-id="' + esc(e.id) + '">' +
      '<button type="button" class="ev-done" data-act="done" aria-pressed="' + (e.done ? 'true' : 'false') + '" aria-label="완료 표시">✓</button>' +
      '<div class="ev-main">' +
        '<div class="ev-top"><span class="ev-time">' + esc(time) + '</span></div>' +
        '<p class="ev-title">' + esc(e.title) + '</p>' +
        '<div class="ev-sub">' + sub.join('') + '</div>' +
      '</div>' +
      '<div class="ev-acts">' +
        '<button type="button" class="a-ics" data-act="ics">폰 캘린더</button>' +
        '<button type="button" data-act="gcal">구글 캘린더</button>' +
        '<button type="button" data-act="edit">수정</button>' +
        '<button type="button" class="a-del" data-act="del">삭제</button>' +
      '</div>' +
    '</div>';
  }

  function renderList() {
    var list = visibleEvents();
    var t = todayYmd();
    if (state.calView === 'month') {
      listTitle.textContent = state.selected === t ? '오늘 · ' + X.dateLabel(state.selected) : X.dateLabel(state.selected);
    } else {
      listTitle.textContent = state.filter === 'done' ? '완료한 일정' : state.filter === 'upcoming' ? '예정된 일정' : '전체 일정';
    }
    listCount.textContent = list.length + '건';
    eventList.innerHTML = list.map(function (e) { return rowHtml(e, state.calView === 'list'); }).join('');
    eventEmpty.hidden = list.length > 0;
    if (!list.length) {
      eventEmpty.querySelector('.empty-ttl').textContent = state.calView === 'list'
        ? (state.events.length ? '조건에 맞는 일정이 없습니다.' : '저장된 일정이 없습니다.')
        : '이 날은 비어 있습니다.';
    }
    renderMeta();
  }

  eventList.addEventListener('click', function (e) {
    var row = e.target.closest('.ev');
    if (!row) return;
    var id = row.dataset.id;
    var ev = state.events.filter(function (x) { return x.id === id; })[0];
    if (!ev) return;
    var act = e.target.dataset.act;
    if (act === 'done') {
      ev.done = !ev.done;
      persist();
      renderAll();
    } else if (act === 'ics') {
      sendFile(X.icsName([ev]), X.buildICS([ev]), 'text/calendar',
        '이 일정을 폰 캘린더 파일로 내려받았습니다',
        '공유 시트에서 캘린더 앱을 고르면 바로 저장됩니다');
    } else if (act === 'gcal') {
      openExternal(X.gcalUrl(ev));
      toast('구글 캘린더에 ‘' + ev.title + '’ 작성 화면을 열었습니다', null, null, 3800);
    } else if (act === 'edit') {
      openEdit(ev);
    } else if (act === 'del') {
      confirmDelete(ev);
    }
  });

  function confirmDelete(ev) {
    if (!window.confirm('“‘' + ev.title + '” 일정을 삭제할까요?')) return;
    state.events = state.events.filter(function (x) { return x.id !== ev.id; });
    persist();
    renderAll();
    toast('삭제했습니다');
  }

  /* ── 수정 모달 ───────────────────────────────────────── */
  function openEdit(ev) {
    state.editId = ev.id;
    $('#eId').value = ev.id;
    $('#eTitle').value = ev.title;
    $('#eDate').value = ev.date;
    $('#eStart').value = ev.start;
    $('#eEnd').value = ev.end;
    ['eDate', 'eStart', 'eEnd'].forEach(function (id) {
      var t = $('#' + id), n = t.parentNode.querySelector('.dt-native');
      if (n) n.value = t.value;
      t.dataset.last = t.value;
    });
    $('#ePlace').value = ev.place;
    $('#eTag').value = ev.tag;
    var rem = $('#eRemind');
    if (!rem.querySelector('option[value="' + (+ev.remind) + '"]')) {
      var o = document.createElement('option');
      o.value = +ev.remind; o.textContent = (X.REMIND_LABEL[ev.remind] || ev.remind + '분 전');
      rem.appendChild(o);
    }
    rem.value = +ev.remind;
    $('#eMemo').value = ev.memo;
    openModal('#mEdit');
  }
  (function editStartSync() {
    var st = $('#eStart'), en = $('#eEnd');
    if (!st || !en) return;
    var orig = { s: '', e: '' };
    st.addEventListener('input', function () {
      var prevS = orig.s || st.dataset.last || '';
      var prevE = orig.e || en.dataset.last || '';
      var dur = 0;
      if (prevS && prevE) dur = VP.toMins(prevE) - VP.toMins(prevS);
      if (!(dur > 0)) dur = state.settings.duration;
      var v = normTime(st.value);
      if (v) {
        en.value = addMinutes(v, dur);
        var nv = en.closest('.dt').querySelector('.dt-native');
        if (nv) nv.value = en.value;
        en.dataset.last = en.value;
      }
    });
    st.addEventListener('focus', function () {
      orig.s = st.value;
      orig.e = en.value;
    });
  })();

  $('#btnEditSave').addEventListener('click', function () {
    var ev = state.events.filter(function (x) { return x.id === state.editId; })[0];
    if (!ev) return closeModal('#mEdit');
    var start = normTime($('#eStart').value) || '';
    var end = normTime($('#eEnd').value) || '';
    if (start && !end) end = addMinutes(start, state.settings.duration);
    if (start && end && VP.toMins(end) <= VP.toMins(start)) end = addMinutes(start, state.settings.duration);
    ev.title = ($('#eTitle').value || '').trim() || '일정';
    var nd = normDate($('#eDate').value);
    if (!nd) {
      var df = $('#eDate');
      df.classList.add('bad');
      try { df.focus(); } catch (e) {}
      toast('날짜를 확인해 주세요 · 예) 2026-12-22');
      return;
    }
    ev.date = nd;
    ev.start = start;
    ev.end = end;
    ev.place = $('#ePlace').value.trim();
    ev.tag = $('#eTag').value;
    ev.remind = +$('#eRemind').value || 0;
    ev.memo = $('#eMemo').value.trim();
    persist();
    closeModal('#mEdit');
    state.selected = ev.date;
    state.cursor = parseYmd(ev.date);
    renderAll();
    toast('수정했습니다');
  });
  $('#btnEditDel').addEventListener('click', function () {
    var ev = state.events.filter(function (x) { return x.id === state.editId; })[0];
    closeModal('#mEdit');
    if (ev) confirmDelete(ev);
  });

  /* ── 보내기 ───────────────────────────────────────────── */
  function monthKey() { return ymd(new Date(state.cursor.getFullYear(), state.cursor.getMonth(), 1)).slice(0, 7); }
  function scopeEvents() {
    if (state.scope === 'month') {
      var mk = monthKey();
      return sortEvents(state.events.filter(function (e) { return String(e.date).slice(0, 7) === mk; }));
    }
    if (state.scope === 'day') {
      return sortEvents(state.events.filter(function (e) { return e.date === state.selected; }));
    }
    return sortEvents(state.events);
  }
  function scopeLabel() {
    if (state.scope === 'month') {
      return state.cursor.getFullYear() + '년 ' + (state.cursor.getMonth() + 1) + '월 일정';
    }
    if (state.scope === 'day') return X.dateLabel(state.selected) + ' 일정';
    return '저장된 일정 전체';
  }

  function renderScope() {
    var all = state.events.length;
    var mk = monthKey();
    var monthN = state.events.filter(function (e) { return String(e.date).slice(0, 7) === mk; }).length;
    var dayN = state.events.filter(function (e) { return e.date === state.selected; }).length;
    $('#scopeAll').textContent = all;
    $('#scopeMonth').textContent = monthN;
    $('#scopeDay').textContent = dayN;
    $$('#scopeRow .chip').forEach(function (b) { b.classList.toggle('on', b.dataset.scope === state.scope); });
    var n = scopeEvents().length;
    $('#scopeDesc').textContent = scopeLabel() + ' ' + n + '건을 보냅니다.' + (state.scope === 'day' ? ' (달력에서 날짜를 고르세요)' : '');
    $('#expNote').textContent = n
      ? '지금 ' + n + '건을 보낼 수 있습니다. ' + (state.settings.key ? 'AI 정리도 켜져 있습니다.' : '일정은 이 브라우저에만 저장됩니다.')
      : '보낼 일정이 없습니다. 먼저 ‘말하기’에서 일정을 정리해 달력에 저장하세요.';
  }
  $$('#scopeRow .chip').forEach(function (b) {
    b.addEventListener('click', function () {
      state.scope = b.dataset.scope;
      renderScope();
    });
  });

  function ensureEvents() {
    var list = scopeEvents();
    if (!list.length) {
      toast('보낼 일정이 없습니다. 먼저 달력에 저장해 주세요');
      return null;
    }
    return list;
  }
  $('#btnIcsAll').addEventListener('click', function () {
    var list = ensureEvents();
    if (!list) return;
    sendFile(X.icsName(list), X.buildICS(list), 'text/calendar',
      list.length + '건을 폰 캘린더 파일로 내려받았습니다 · 파일을 눌러 추가하세요',
      list.length + '건을 공유 시트로 보냈습니다 · 캘린더 앱을 고르세요');
  });
  $('#btnCsv').addEventListener('click', function () {
    var list = ensureEvents();
    if (!list) return;
    sendFile(X.csvName(list), X.buildCSV(list), 'text/csv',
      '엑셀 파일을 내려받았습니다 · 엑셀에서 바로 열립니다',
      '공유 시트에서 엑셀·시트 앱을 고르면 바로 저장됩니다');
  });
  $('#btnCopyBrief').addEventListener('click', function () {
    var list = ensureEvents();
    if (!list) return;
    copyText(X.buildBriefing(list), list.length + '건 브리핑을 복사했습니다 · 단톡방에 붙여넣으세요');
  });
  $('#btnGcalNext').addEventListener('click', function () {
    var list = ensureEvents();
    if (!list) return;
    var t = todayYmd();
    var pick = list.filter(function (e) { return !e.done && e.date >= t; })[0] || list[0];
    openExternal(X.gcalUrl(pick));
    toast('구글 캘린더에 ‘' + pick.title + '’ 작성 화면을 열었습니다', null, null, 3800);
  });

  function renderSelect() {
    var list = sortEvents(state.events);
    $('#selList').innerHTML = list.map(function (e) {
      return '<label class="sel-item"><input type="checkbox" data-id="' + esc(e.id) + '" checked />' +
        '<span><span class="t">' + esc(e.title) + '</span>' +
        '<span class="s">' + esc(X.dateLabel(e.date)) + ' · ' + esc(e.start || '시간 미정') + (e.place ? ' · ' + esc(e.place) : '') + '</span></span></label>';
    }).join('');
    $('#selAll').checked = true;
    updateSelCount();
  }
  function selectedIds() {
    return $$('#selList input[type="checkbox"]').filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.id; });
  }
  function updateSelCount() {
    var n = selectedIds().length;
    $('#selCount').textContent = n + '건 선택';
    $('#btnSelIcs').disabled = n === 0;
  }
  $('#btnIcsSelect').addEventListener('click', function () {
    if (!ensureEvents()) return;
    renderSelect();
    openModal('#mSelect');
  });
  $('#selList').addEventListener('change', updateSelCount);
  $('#selAll').addEventListener('change', function () {
    var on = $('#selAll').checked;
    $$('#selList input[type="checkbox"]').forEach(function (c) { c.checked = on; });
    updateSelCount();
  });
  $('#btnSelIcs').addEventListener('click', function () {
    var ids = selectedIds();
    var list = sortEvents(state.events.filter(function (e) { return ids.indexOf(e.id) >= 0; }));
    if (!list.length) return;
    sendFile(X.icsName(list), X.buildICS(list), 'text/calendar',
      '고른 ' + list.length + '건을 폰 캘린더 파일로 내려받았습니다',
      '고른 ' + list.length + '건을 공유 시트로 보냈습니다 · 캘린더 앱을 고르세요');
    closeModal('#mSelect');
  });

  /* ── 설정 ─────────────────────────────────────────────── */
  function maskKey(k) {
    if (!k) return '';
    return 'sk-…' + k.slice(-4);
  }
  function syncSettingsUi() {
    $('#setKey').value = state.settings.key ? state.settings.key : '';
    $('#setModel').value = state.settings.model;
    $('#setDuration').value = String(state.settings.duration);
    $('#setRemind').value = String(state.settings.remind);
    var on = !!state.settings.key;
    $('#aiBadge').textContent = on ? '켜짐' : '꺼짐';
    $('#aiBadge').classList.toggle('on', on);
    $('#keyState').textContent = on ? '저장됨 (' + maskKey(state.settings.key) + ')' : '저장된 키 없음';
    btnAi.hidden = !on;
    btnAi.disabled = !on;
    $('#aiNote').textContent = on
      ? 'AI 정리가 켜져 있습니다. 긴 회의록은 ‘AI로 정리’로, 짧은 문장은 ‘일정 정리하기’로 정리하세요.'
      : '설정에서 OpenAI 키를 넣으면 긴 회의록을 AI로 정리합니다. 키가 없으면 내장 엔진이 서버 없이 동작합니다.';
    $('#homeAiBadge').textContent = on ? 'AI 켜짐' : 'AI 꺼짐';
    $('#homeAiBadge').classList.toggle('mc-badge-soft', !on);
    syncAutoSaveUi();
    syncPushUi();
  }
  $('#btnSaveKey').addEventListener('click', function () {
    var k = $('#setKey').value.trim();
    if (!k) { toast('키를 입력하거나, 키 없이 쓰려면 그대로 두세요'); return; }
    state.settings.key = k;
    state.settings.model = $('#setModel').value.trim() || 'gpt-4o-mini';
    write(LS_SET, state.settings);
    syncSettingsUi();
    toast('키를 저장했습니다 · 이 브라우저에만 보관됩니다');
  });
  $('#btnDelKey').addEventListener('click', function () {
    state.settings.key = '';
    write(LS_SET, state.settings);
    syncSettingsUi();
    toast('키를 삭제했습니다');
  });
  $('#setDuration').addEventListener('change', function () {
    state.settings.duration = +this.value;
    write(LS_SET, state.settings);
  });
  $('#setRemind').addEventListener('change', function () {
    state.settings.remind = +this.value;
    write(LS_SET, state.settings);
  });
  $('#btnResetAll').addEventListener('click', function () {
    if (!state.events.length) { toast('저장된 일정이 없습니다'); return; }
    if (!window.confirm('저장된 일정 ' + state.events.length + '건을 모두 삭제할까요? 이 브라우저에서만 지워집니다.')) return;
    state.events = [];
    persist();
    renderAll();
    toast('모든 일정을 삭제했습니다');
  });
  $('#btnHelp').addEventListener('click', function () { openModal('#mHelp'); });
  $('#btnHelpTop').addEventListener('click', function () { openModal('#mHelp'); });

  /* ── AI 정리 ─────────────────────────────────────────── */
  function aiPrompt() {
    var d = new Date();
    return '너는 한국어 일정 정리 비서다. 오늘은 ' + ymd(d) + ' ' + WEEK[d.getDay()] + '요일이다.\n' +
      '사용자가 말하거나 붙여넣은 내용에서 일정을 빠짐없이 추출해 JSON으로만 답한다.\n' +
      '규칙:\n' +
      '- 한 문장에 여러 일정이 있으면 각각 나눈다.\n' +
      '- 상대 날짜(오늘/내일/모레/이번 주/다음 주 요일/3일 뒤)는 오늘을 기준으로 실제 날짜 YYYY-MM-DD로 계산한다.\n' +
      '- 시간이 없으면 start와 end는 빈 문자열로 둔다. 시간이 있으면 24시간제 HH:MM, 종료가 없으면 1시간 뒤로 둔다.\n' +
      '- 오전/오후를 말하지 않았으면 1~6시는 오후, 7~11시는 오전으로 본다.\n' +
      '- place는 장소 이름만, 없으면 "".\n' +
      '- tag는 미팅, 현장, 발주, 업무, 개인, 기타 중 하나.\n' +
      '- remind는 0, 10, 30, 60 중 하나(분). 언급이 없으면 0.\n' +
      '- memo는 괄호·준비물 같은 부가 정보, 없으면 "".\n' +
      '- title은 날짜·시간 표현을 뺀 간결한 제목.\n' +
      '응답 형식: {"events":[{"title":"","date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM","place":"","tag":"","remind":0,"memo":""}]}\n' +
      '예: "내일 2시 성수동 사무실 미팅" → {"events":[{"title":"미팅","date":"' + ymd(VP.addDays(d, 1)) + '","start":"14:00","end":"15:00","place":"성수동 사무실","tag":"미팅","remind":0,"memo":""}]}';
  }

  async function aiParse() {
    var key = state.settings.key;
    if (!key) { toast('설정에서 OpenAI API 키를 먼저 넣어 주세요'); go('settings'); return; }
    var text = inputText.value.trim();
    if (!text) { toast('먼저 말하거나 붙여넣어 주세요'); inputText.focus(); return; }
    var old = btnAi.textContent;
    btnAi.disabled = true;
    btnAi.textContent = 'AI 정리 중…';
    try {
      var res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({
          model: state.settings.model || 'gpt-4o-mini',
          temperature: 0.15,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: aiPrompt() },
            { role: 'user', content: text }
          ]
        })
      });
      if (!res.ok) {
        var msg = '';
        try { var j = await res.json(); msg = j.error && j.error.message ? j.error.message : ''; } catch (e) {}
        throw new Error(res.status === 401 ? '키가 올바르지 않습니다' : 'HTTP ' + res.status + (msg ? ' · ' + msg : ''));
      }
      var data = await res.json();
      var content = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
      var parsed = JSON.parse(content);
      var arr = Array.isArray(parsed.events) ? parsed.events : (Array.isArray(parsed) ? parsed : []);
      var list = arr.map(function (e) {
        var d = /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : todayYmd();
        var st = /^\d{2}:\d{2}$/.test(e.start || '') ? e.start : '';
        var en = /^\d{2}:\d{2}$/.test(e.end || '') ? e.end : (st ? addMinutes(st, state.settings.duration) : '');
        return toDraft({
          title: (e.title || '일정').slice(0, 80), date: d, start: st, end: en,
          place: e.place || '', tag: e.tag, remind: +e.remind || 0, memo: e.memo || ''
        });
      });
      if (!list.length) throw new Error('일정을 찾지 못했습니다');
      state.drafts = list;
      state.openUid = null;
      renderDrafts();
      toast('AI로 ' + list.length + '건을 정리했습니다 · 확인하고 저장하세요');
      $('#draftsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      runParse(true);
      toast('AI 정리에 실패했습니다(' + (err.message || '오류') + ') · 내장 엔진으로 정리했습니다');
    } finally {
      btnAi.textContent = old;
      btnAi.disabled = !state.settings.key;
    }
  }
  btnAi.addEventListener('click', aiParse);

  /* ── 🔔 오늘의 스케줄 · 브라우저 알림 ───────────────────── */
  function nowMins(d) { d = d || new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function todayList() {
    var t = todayYmd();
    return sortEvents(state.events.filter(function (e) { return e.date === t; }));
  }
  function pendingToday() { return todayList().filter(function (e) { return !e.done; }); }

  function relLabel(ev, now) {
    now = now || new Date();
    if (ev.done) return '완료';
    if (!ev.start) return '시간 미정';
    var s = VP.toMins(ev.start);
    var e = ev.end ? VP.toMins(ev.end) : s + 60;
    var cur = nowMins(now);
    var rem = +ev.remind || 0;
    if (cur >= s && cur < e) return '진행 중';
    if (cur >= e) return '지나간 일정';
    var left = s - cur;
    var tail = left < 60
      ? left + '분 뒤'
      : Math.floor(left / 60) + '시간' + (left % 60 ? ' ' + (left % 60) + '분' : '') + ' 뒤';
    if (rem > 0) tail += (cur >= s - rem ? ' · 알림 시간' : ' · 알림 ' + rem + '분 전');
    return tail;
  }

  function todayRowHtml(e, withRel) {
    var time = e.start ? e.start : '종일';
    var sub = [];
    if (withRel) sub.push(relLabel(e));
    if (e.place && !titlesWith(e.place, e.title)) sub.push(e.place);
    return '<li class="trow" data-id="' + esc(e.id) + '" data-date="' + esc(e.date) + '">' +
      '<span class="tr-time">' + esc(time) + '</span>' +
      '<span class="tr-main"><b>' + esc(e.title) + '</b>' +
        (sub.length ? '<em>' + esc(sub.join(' · ')) + '</em>' : '') + '</span>' +
      '<i class="tr-dot" data-tag="' + esc(e.tag) + '" aria-hidden="true"></i>' +
    '</li>';
  }

  function renderToday() {
    var list = pendingToday();
    var badge = $('#bellBadge');
    if (badge) {
      badge.textContent = list.length > 9 ? '9+' : String(list.length);
      badge.hidden = !list.length;
    }
    var card = $('#homeToday');
    if (card) {
      card.hidden = !list.length;
      if (list.length) {
        $('#homeTodayN').textContent = list.length + '건';
        $('#homeTodayList').innerHTML = list.slice(0, 4).map(function (e) { return todayRowHtml(e, true); }).join('');
        var more = $('#homeTodayMore');
        if (more) {
          more.hidden = list.length <= 4;
          more.textContent = '나머지 ' + (list.length - 4) + '건 더 보기';
        }
      }
    }
    var ml = $('#todayModalList');
    if (ml) {
      var all = todayList();
      $('#todayModalDesc').textContent = X.dateLabel(todayYmd()) + ' · ' + (list.length ? '예정 ' + list.length + '건' : '예정된 일정 없음') +
        (all.length !== list.length ? ' (완료 ' + (all.length - list.length) + '건)' : '');
      ml.innerHTML = all.length
        ? all.map(function (e) { return todayRowHtml(e, true); }).join('')
        : '<p class="fine">오늘은 등록된 일정이 없습니다. 말하기에서 일정을 추가해 보세요.</p>';
    }
    syncPushUi();
  }

  function openToday(ev) {
    state.selected = ev.date;
    state.cursor = parseYmd(ev.date);
    $$('.modal.open').forEach(function (m) { closeModal(m); });
    go('calendar');
    renderCalendar();
    renderList();
  }
  ['#homeTodayList', '#todayModalList'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('click', function (e) {
      var li = e.target.closest('.trow');
      if (!li) return;
      var ev = findEvent(li.dataset.id);
      if (ev) openToday(ev);
    });
  });
  $('#btnBell').addEventListener('click', function () {
    renderToday();
    openModal('#mToday');
  });
  $('#btnBellAll').addEventListener('click', function () {
    renderToday();
    openModal('#mToday');
  });
  var moreBtn = $('#homeTodayMore');
  if (moreBtn) moreBtn.addEventListener('click', function () { renderToday(); openModal('#mToday'); });
  var goCalBtn = $('#btnTodayToCal');
  if (goCalBtn) goCalBtn.addEventListener('click', function () {
    closeModal('#mToday');
    state.selected = todayYmd();
    state.cursor = parseYmd(todayYmd());
    go('calendar');
    renderCalendar();
    renderList();
  });
  var goSetBtn = $('#btnTodayToSet');
  if (goSetBtn) goSetBtn.addEventListener('click', function () { closeModal('#mToday'); go('settings'); });

  function pushSupported() { return typeof window.Notification === 'function'; }
  function pushPermission() {
    try { return pushSupported() ? window.Notification.permission : 'unsupported'; }
    catch (e) { return 'unsupported'; }
  }
  function pushOn() { return !!state.settings.push && pushPermission() === 'granted'; }

  function saveNotify() { write(LS_NOTIFY, NOTIFY); }

  function fireNote(title, body, tag) {
    var shown = false;
    if (pushOn()) {
      try {
        var n = new window.Notification(title, { body: body || '', tag: tag || '', lang: 'ko-KR', silent: false });
        n.onclick = function () { try { window.focus(); } catch (e) {} n.close(); };
        shown = true;
      } catch (e) { shown = false; }
    }
    toast('🔔 ' + title + (body ? ' · ' + body : ''));
    return shown;
  }

  /* 하루 1번 — 오늘 일정 요약 알림 */
  function dailySummary(now) {
    now = now || new Date();
    var t = ymd(now);
    if (NOTIFY.summary === t) return false;
    var list = state.events.filter(function (e) { return e.date === t && !e.done; });
    NOTIFY.summary = t;
    saveNotify();
    if (!list.length) return false;
    var s = sortEvents(list);
    var body = s.slice(0, 3).map(function (e) {
      return (e.start || '시간 미정') + ' ' + e.title;
    }).join(' · ') + (s.length > 3 ? ' 외 ' + (s.length - 3) + '건' : '');
    fireNote('오늘 일정 ' + s.length + '건', body, 'summary-' + t);
    return true;
  }

  /* 30초마다 — 설정한 알림 시각(remind)에 맞춰 일정별 1회 알림 */
  function notifyTick(now) {
    now = now || new Date();
    var t = ymd(now), cur = nowMins(now), fired = [];
    Object.keys(NOTIFY.sent).forEach(function (k) {
      if (k.indexOf(t) < 0) delete NOTIFY.sent[k];
    });
    state.events.forEach(function (e) {
      if (e.date !== t || e.done || !e.start) return;
      var s = VP.toMins(e.start);
      if (s == null) return;
      var fireAt = s - (+e.remind || 0);
      if (!(cur >= fireAt && cur - fireAt <= 3)) return;
      var key = 'ev-' + e.id + '-' + t;
      if (NOTIFY.sent[key]) return;
      NOTIFY.sent[key] = Date.now();
      var left = s - cur;
      var when = left > 0 ? left + '분 뒤' : '지금';
      var body = [e.start + (e.end ? '–' + e.end : ''), e.place].filter(Boolean).join(' · ');
      fireNote(when + ' · ' + e.title, body, key);
      fired.push(e.id);
    });
    if (fired.length) saveNotify();
    return fired;
  }

  function togglePush() {
    if (!pushSupported()) { toast('이 브라우저는 알림을 지원하지 않습니다'); return false; }
    if (pushOn()) {
      state.settings.push = false;
      write(LS_SET, state.settings);
      syncPushUi();
      toast('🔔 알림을 껐습니다 · 설정에서 언제든 다시 켤 수 있습니다');
      return false;
    }
    var perm = pushPermission();
    if (perm === 'denied') {
      toast('브라우저에서 알림이 차단되어 있습니다 · 주소창 자물쇠 → 알림 허용');
      syncPushUi();
      return false;
    }
    function grant() {
      state.settings.push = true;
      write(LS_SET, state.settings);
      syncPushUi();
      fireNote('알림을 켰습니다', '오늘 일정 ' + pendingToday().length + '건 · 설정한 시각에 알려 드립니다', 'on-' + Date.now());
      toast('🔔 당일 스케줄 알림을 켰습니다');
      dailySummary();
    }
    if (perm === 'granted') { grant(); return true; }
    try {
      var r = window.Notification.requestPermission(function (res) {
        if (res === 'granted') grant(); else { syncPushUi(); toast('알림이 허용되지 않았습니다'); }
      });
      if (r && typeof r.then === 'function') {
        r.then(function (res) {
          if (res === 'granted') grant(); else { syncPushUi(); }
        });
      }
    } catch (e) {
      toast('알림 권한을 요청하지 못했습니다');
    }
    return false;
  }

  function syncPushUi() {
    var on = pushOn();
    var perm = pushPermission();
    var label = on ? '🔔 알림 끄기' : '🔔 알림 켜기';
    ['#btnPushToggle', '#btnPushSet'].forEach(function (sel) {
      var b = $(sel);
      if (b) { b.textContent = label; b.classList.toggle('is-on', on); }
    });
    ['#setPush', '#pushToggle'].forEach(function (sel) {
      var c = $(sel);
      if (c) c.checked = on;
    });
    var txt = on ? '켜짐 · 오늘 일정 N건을 알려 드립니다' : (perm === 'denied' ? '차단됨 · 주소창 자물쇠에서 알림을 허용해 주세요' : '꺼짐');
    if (on) txt = '켜짐 · 오늘 일정 ' + pendingToday().length + '건 · 정한 시각에 알려 드립니다';
    var setState = $('#setPushState');
    if (setState) setState.textContent = txt;
    var shortTxt = on ? '켜짐' : (perm === 'denied' ? '차단됨' : '꺼짐');
    var quick = $('#pushStateTxt');
    if (quick) quick.textContent = shortTxt;
    var note = $('#pushNote');
    if (note) {
      note.textContent = perm === 'unsupported'
        ? '이 브라우저는 알림을 지원하지 않습니다. 앱 안의 오늘 스케줄 카드는 그대로 쓸 수 있습니다.'
        : '설정에서 직접 켠 경우에만 브라우저 알림을 보냅니다. 끄면 앱 안 알림만 남습니다.';
    }
  }
  ['#btnPushToggle', '#btnPushSet'].forEach(function (sel) {
    var b = $(sel);
    if (b) b.addEventListener('click', togglePush);
  });
  ['#setPush', '#pushToggle'].forEach(function (sel) {
    var c = $(sel);
    if (c) c.addEventListener('change', function () { togglePush(); this.checked = pushOn(); });
  });

  /* ── 📲 바탕화면 앱 설치 (PWA) ────────────────────────── */
  var deferredPrompt = null;
  var installedFlag = false;

  function isStandalone() {
    try {
      if (window.matchMedia) {
        if (window.matchMedia('(display-mode: standalone)').matches) return true;
        if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
        if (window.matchMedia('(display-mode: minimal-ui)').matches) return true;
      }
    } catch (e) {}
    return navigator.standalone === true; // 아이폰 사파리 홈 화면 앱
  }
  function isIOS() {
    if (/iPhone|iPad|iPod/i.test(UA)) return true;
    return /Macintosh/.test(UA) && navigator.maxTouchPoints > 1; // iPadOS 13+
  }
  function isAndroid() { return /Android/i.test(UA); }

  function syncInstallUi() {
    var done = isStandalone() || installedFlag;
    var card = $('#homeInstall');
    if (card) card.hidden = done;
    var badge = $('#installBadge');
    if (!badge) return;
    var desc = $('#installDesc'), row = $('#installRow'), note = $('#installState');
    if (done) {
      badge.textContent = '실행 중';
      badge.classList.add('on');
      if (desc) desc.textContent = '바탕화면에 설치된 앱으로 열려 있습니다. 주소창 없이 전체 화면으로 동작하고, 저장된 일정은 이 기기에 그대로 남습니다.';
      if (row) row.hidden = true;
      if (note) { note.hidden = false; note.textContent = '✅ 바탕화면 앱으로 실행 중'; }
    } else {
      badge.textContent = '설치 가능';
      badge.classList.remove('on');
      if (desc) desc.textContent = '홈 화면에 아이콘을 만들면 주소창 없이 앱처럼 열리고, 인터넷이 잠깐 끊겨도 일정이 그대로 열립니다.';
      if (row) row.hidden = false;
      if (note) { note.hidden = false; note.textContent = '설치 파일이 따로 필요 없습니다 · 지금 이 주소가 그대로 앱이 됩니다.'; }
    }
  }

  var INSTALL_GUIDE = {
    ios: {
      lead: '아이폰·아이패드는 설치 팝업이 없습니다. 사파리에서 두 번만 누르면 홈 화면에 앱처럼 추가됩니다.',
      steps: ['사파리 <b>아래(또는 위) 공유 버튼 □↑</b>을 누릅니다.',
              '목록에서 <b>‘홈 화면에 추가’</b>를 고르고 오른쪽 위 <b>‘추가’</b>를 누릅니다.'],
      tip: '아이폰은 사파리에서만 홈 화면 추가가 됩니다. 카톡·인스타 안에서 열렸다면 먼저 사파리로 열어 주세요.'
    },
    android: {
      lead: '크롬·삼성 인터넷에서는 주소창 옆 메뉴로 바로 설치합니다.',
      steps: ['오른쪽 위 <b>⋮</b> (삼성 인터넷은 아래 <b>≡</b>) 메뉴를 엽니다.',
              '<b>‘앱 설치’</b> 또는 <b>‘홈 화면에 추가’</b>를 누릅니다.'],
      tip: '‘앱 설치’가 보이지 않으면 이 화면을 한 번 새로고침한 뒤 다시 눌러 주세요.'
    },
    desktop: {
      lead: 'PC 크롬·엣지는 주소창 오른쪽 설치 아이콘으로 설치합니다.',
      steps: ['주소창 오른쪽 <b>설치 아이콘</b>(모니터에 ↓) 또는 ⋮ 메뉴의 <b>‘앱 설치’</b>를 누릅니다.',
              '<b>‘설치’</b>를 누르면 프로그램처럼 창이 열리고 바탕화면·시작 메뉴에 아이콘이 생깁니다.'],
      tip: 'PC에서는 설치한 앱을 크롬 앱 목록에서도 열 수 있습니다.'
    },
    inapp: {
      lead: '지금은 카톡·인스타 같은 앱 안 브라우저입니다. 여기서는 바탕화면에 추가되지 않습니다.',
      steps: ['오른쪽 위 <b>⋮</b> → <b>‘다른 브라우저로 열기’</b>를 눌러 크롬·사파리로 엽니다.',
              '브라우저에서 <b>📲 바탕화면에 앱 설치하기</b>를 다시 누릅니다.'],
      tip: '주소를 복사해 두면 브라우저 주소창에 붙여넣기만 하면 됩니다.',
      copy: true
    }
  };

  function showInstallGuide(kind) {
    var g = INSTALL_GUIDE[kind] || INSTALL_GUIDE.desktop;
    $('#instLead').textContent = g.lead;
    $('#instSteps').innerHTML = g.steps.map(function (s, i) {
      return '<li><span>' + (i + 1) + '</span><div>' + s + '</div></li>';
    }).join('');
    $('#instTip').textContent = g.tip || '';
    $('#instTip').hidden = !g.tip;
    $('#btnInstCopy').hidden = !g.copy;
    openModal('#mInstall');
  }

  function installApp() {
    if (isStandalone()) { toast('이미 바탕화면 앱으로 실행 중입니다'); return; }
    if (installedFlag) { toast('이미 설치했습니다 · 바탕화면의 보이스플랜 아이콘으로 열어 주세요'); return; }
    if (isInAppBrowser()) { showInstallGuide('inapp'); return; }
    if (deferredPrompt) {
      var p = deferredPrompt;
      deferredPrompt = null;
      try {
        p.prompt();
        var choice = p.userChoice;
        if (choice && typeof choice.then === 'function') {
          choice.then(function (res) {
            if (res && res.outcome === 'dismissed') {
              toast('설치를 취소했습니다 · 설정에서 다시 할 수 있습니다');
            } else {
              installedFlag = true;
              syncInstallUi();
              toast('바탕화면에 설치했습니다 · 아이콘을 눌러 여세요');
            }
          }, function () { syncInstallUi(); });
        }
      } catch (e) {
        showInstallGuide(isIOS() ? 'ios' : (isAndroid() ? 'android' : 'desktop'));
      }
      syncInstallUi();
      return;
    }
    showInstallGuide(isIOS() ? 'ios' : (isAndroid() ? 'android' : 'desktop'));
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    syncInstallUi();
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    installedFlag = true;
    syncInstallUi();
    toast('바탕화면에 설치했습니다 · 아이콘을 눌러 여세요');
  });
  ['#btnInstallHome', '#btnInstallSet'].forEach(function (sel) {
    var b = $(sel);
    if (b) b.addEventListener('click', installApp);
  });
  var btnInstCopy = $('#btnInstCopy');
  if (btnInstCopy) btnInstCopy.addEventListener('click', function () {
    copyText(String(location.href).split('#')[0], '주소를 복사했습니다 · 브라우저 주소창에 붙여넣어 주세요');
  });
  try {
    var mqStandalone = window.matchMedia('(display-mode: standalone)');
    if (mqStandalone && mqStandalone.addEventListener) {
      mqStandalone.addEventListener('change', syncInstallUi);
    }
  } catch (e) {}

  // 서비스 워커 — 설치 요건(등록 + fetch 처리)을 채우고, 인터넷이 끊겨도 앱이 열리게 한다
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      try {
        navigator.serviceWorker.register('sw.js', { scope: './' }).then(null, function () {});
      } catch (e) {}
    });
  }

  /* ── 렌더 ─────────────────────────────────────────────── */
  function renderUpcoming() {
    var t = todayYmd();
    var up = sortEvents(state.events.filter(function (e) { return !e.done && e.date >= t; })).slice(0, 4);
    var box = $('#homeUpcoming');
    if (!box) return;
    box.hidden = !up.length;
    $('#homeUpList').innerHTML = up.map(function (e) {
      return '<li data-date="' + esc(e.date) + '" data-id="' + esc(e.id) + '">' +
        '<span class="up-day">' + esc(X.shortDate(e.date)) + '</span>' +
        '<span class="up-time">' + esc(e.start || '종일') + '</span>' +
        '<span class="up-title">' + esc(e.title) + '</span>' +
        '<i class="up-dot" data-tag="' + esc(e.tag) + '"></i></li>';
    }).join('');
  }
  $('#homeUpList').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-date]');
    if (!li) return;
    state.selected = li.dataset.date;
    state.cursor = parseYmd(li.dataset.date);
    go('calendar');
    renderCalendar();
    renderList();
  });

  function renderMeta() {
    var t = todayYmd();
    var d = new Date();
    $('#todayDate').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEK[d.getDay()] + ')';
    var n = state.events.filter(function (e) { return e.date === t && !e.done; }).length;
    $('#todayCount').textContent = n;
    $('#homeTodayBadge').textContent = '오늘 ' + n + '건';
    $('#homeCalBadge').textContent = state.events.length + '건';
    $('#homeExpBadge').textContent = state.events.length + '건';
    var badge = $('#navCalCount');
    badge.textContent = state.events.length;
    badge.classList.toggle('is-zero', state.events.length === 0);
    $('#calTotal').textContent = state.events.length;
    renderUpcoming();
    renderScope();
    renderToday();
  }
  function renderAll() {
    renderDrafts();
    renderSaved();
    renderBaseDay();
    syncAutoSaveUi();
    renderCalendar();
    renderList();
    renderMeta();
    syncSettingsUi();
    renderToday();
    syncInstallUi();
  }
  function persist() { write(LS_EV, state.events); }

  // 시작
  var hashView = viewFromHash();
  go(hashView || 'home');
  setCalView('month');
  renderAll();

  // 알림 — 설정에서 직접 켠 사람에게만. 30초마다 알림 시각을 확인하고, 하루 1번 오늘 요약
  try {
    notifyTick();
    if (pushOn()) dailySummary();
    setInterval(function () { try { notifyTick(); } catch (e) {} }, 30000);
  } catch (e) {}

  // 테스트·디버그용 (비밀값 없음)
  window.VPApp = {
    state: state,
    parse: VP.parse,
    go: go,
    renderAll: renderAll,
    events: function () { return state.events.slice(); },
    drafts: function () { return state.drafts.slice(); },
    scopeEvents: scopeEvents,
    renderToday: renderToday,
    relLabel: relLabel,
    notify: {
      tick: notifyTick,
      summary: dailySummary,
      sent: function () { return NOTIFY; },
      permission: pushPermission,
      on: pushOn,
      toggle: togglePush
    },
    setDefaultDate: function (d) { state.defaultDate = d; renderBaseDay(); },
    parseText: parseText,
    /* 모바일 공유·외부 열기 (검수용) */
    platform: { isInAppBrowser: isInAppBrowser, isMobile: isMobile },
    install: {
      state: function () { return isStandalone() ? 'standalone' : (installedFlag ? 'installed' : 'browser'); },
      guide: showInstallGuide,
      prompt: installApp,
      sync: syncInstallUi,
      hasPrompt: function () { return !!deferredPrompt; }
    },
    download: download,
    openExternal: openExternal
  };
})();
