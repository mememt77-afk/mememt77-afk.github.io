/*! 보이스플랜 app.js — 입력·파싱·수정·달력·내보내기 UI */
(function () {
  'use strict';

  var VP = window.VP, X = window.VPX;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS_EV = 'voiceplan.events.v1';
  var LS_SET = 'voiceplan.settings.v1';
  var LS_SCRATCH = 'voiceplan.drafts.v1';
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var LS_BANNER = 'voiceplan.bannerHidden';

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
      remind: [0, 10, 30, 60].indexOf(+s.remind) >= 0 ? +s.remind : d.remind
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
    view: 'month',
    cursor: parseYmd(todayYmd()),
    selected: todayYmd(),
    filter: 'all',
    editId: null,
    sel: {}
  };

  /* ── 공통 UI ──────────────────────────────────────────── */
  var toastEl = $('#toast'), toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    m.classList.add('open');
    m.setAttribute('aria-hidden', 'false');
    var f = m.querySelector('input,select,textarea,button');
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
    if (e.key === 'Escape') {
      $$('.modal.open').forEach(function (m) { closeModal(m); });
    }
  });

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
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

  /* ── 입력 ─────────────────────────────────────────────── */
  var inputText = $('#inputText');
  var btnParse = $('#btnParse'), btnAi = $('#btnAiParse');
  var micNote = $('#micNote');

  var EXAMPLES = [
    '내일 오후 2시 신도림 현장 미팅이랑 금요일 오전 10시 30분 자재 발주, 다음 주 월요일 6시 거래처 식사',
    '오늘 4시 강남역 2번 출구에서 신규 거래처 미팅 (카탈로그 챙기기), 내일 11시 견적서 제출, 모레 저녁 7시 팀 회식',
    '오늘 9시 오픈 준비, 11시 자재 발주 전화, 오후 4시 마감 정산, 내일 10시 본사 납품 (송장 출력), 30분 전에 알려줘'
  ];
  $$('.ex').forEach(function (b) {
    b.addEventListener('click', function () {
      inputText.value = EXAMPLES[+b.dataset.ex] || EXAMPLES[0];
      inputText.focus();
      runParse();
    });
  });

  function toDraft(e) {
    return {
      title: e.title, date: e.date, start: e.start || '', end: e.end || '',
      place: e.place || '', tag: VP.TAGS.indexOf(e.tag) >= 0 ? e.tag : '기타',
      remind: [0, 10, 30, 60, 120].indexOf(+e.remind) >= 0 ? +e.remind : 0,
      memo: e.memo || ''
    };
  }

  function runParse(silent) {
    var text = inputText.value.trim();
    if (!text) {
      toast('먼저 말하거나 붙여넣어 주세요');
      inputText.focus();
      return;
    }
    var res = VP.parse(text, new Date(), {
      defaultMinutes: state.settings.duration,
      defaultRemind: state.settings.remind
    });
    if (!res.length) {
      toast('일정을 찾지 못했습니다. 날짜나 시간을 넣어 다시 말해 주세요');
      return;
    }
    state.drafts = res.map(toDraft);
    renderDrafts();
    if (!silent) toast(res.length + '건으로 나눴습니다. 확인하고 저장하세요');
    if (window.innerWidth < 1024) {
      var y = $('#review').getBoundingClientRect().top + window.pageYOffset - 70;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }
  btnParse.addEventListener('click', function () { runParse(); });
  inputText.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') runParse();
  });

  /* ── 음성 인식 ────────────────────────────────────────── */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, want = false, listening = false, micTimer = null, micStart = 0, paused = false;
  var btnMic = $('#btnMic'), micLabel = $('#micLabel'), micStatus = $('#micStatus'),
    micTimerEl = $('#micTimer'), micInterim = $('#micInterim'), btnResume = $('#btnResume'), btnClear = $('#btnClear');

  function micUi(mode, msg) {
    btnMic.classList.toggle('is-live', mode === 'live');
    btnMic.setAttribute('aria-pressed', mode === 'live' ? 'true' : 'false');
    micLabel.textContent = mode === 'live' ? '듣는 중' : (paused ? '계속' : '시작');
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
      }
    };
    return rec;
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
    var ua = navigator.userAgent || '';
    var inApp = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|Snapchat|TikTok/i.test(ua);
    var banner = $('#inappBanner');
    if (!inApp) return;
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
  var saveAllBtn = $('#btnSaveAll');

  function remindOptions(cur) {
    var opts = [[0, '없음'], [10, '10분 전'], [30, '30분 전'], [60, '1시간 전'], [120, '2시간 전']];
    return opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (+cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }

  function renderDrafts() {
    var has = state.drafts.length > 0;
    draftEmpty.hidden = has;
    saveAllBtn.hidden = !has;
    draftList.innerHTML = state.drafts.map(function (d, i) {
      return '<article class="draft" data-i="' + i + '">' +
        '<div class="draft-top">' +
          '<span class="draft-no">' + pad2(i + 1) + '</span>' +
          '<div class="tag-pick" role="group" aria-label="태그">' +
            VP.TAGS.map(function (t) {
              return '<button type="button" data-tag="' + t + '" class="' + (d.tag === t ? 'on' : '') + '">' + t + '</button>';
            }).join('') +
          '</div>' +
          '<button type="button" class="draft-x" data-act="drop" aria-label="이 카드 삭제">✕</button>' +
        '</div>' +
        '<label class="field field-title"><span class="sr-only">제목</span>' +
          '<input type="text" data-f="title" value="' + esc(d.title) + '" placeholder="제목" /></label>' +
        '<div class="field-row">' +
          '<label class="field"><span>날짜</span>' + dtField('date', 'date', d.date, true) + '</label>' +
          '<label class="field"><span>시작</span>' + dtField('time', 'start', d.start, false) + '</label>' +
          '<label class="field"><span>종료</span>' + dtField('time', 'end', d.end, false) + '</label>' +
        '</div>' +
        '<div class="field-row two">' +
          '<label class="field"><span>장소</span><input type="text" data-f="place" value="' + esc(d.place) + '" placeholder="예) 신도림 현장" /></label>' +
          '<label class="field"><span>알림</span><select data-f="remind">' + remindOptions(d.remind) + '</select></label>' +
        '</div>' +
        '<label class="field field-memo"><span>메모</span><textarea data-f="memo" rows="1" placeholder="참고할 내용이 있으면 적어 두세요">' + esc(d.memo) + '</textarea></label>' +
        '<div class="draft-foot">' +
          '<span class="draft-state">' + (d.start ? '저장하면 달력에 바로 표시됩니다' : '시간 미정 · 종일 일정으로 저장됩니다') + '</span>' +
          '<button type="button" class="btn btn-ink btn-sm" data-act="save">저장</button>' +
        '</div>' +
      '</article>';
    }).join('');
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
      setTimeout(function () { tx.classList.remove('bad'); }, 1200);
    }
    tx.dispatchEvent(new Event('input', { bubbles: true }));
    syncDow(tx.closest('.dt'));
  });

  draftList.addEventListener('input', function (e) {
    var card = e.target.closest('.draft'), f = e.target.dataset.f;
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
      return;
    }
    d[f] = f === 'remind' ? +e.target.value : e.target.value;
    var st = card.querySelector('.draft-state');
    if (st && f === 'start') st.textContent = d.start ? '저장하면 달력에 바로 표시됩니다' : '시간 미정 · 종일 일정으로 저장됩니다';
  });
  draftList.addEventListener('click', function (e) {
    var card = e.target.closest('.draft');
    if (!card) return;
    var i = +card.dataset.i, d = state.drafts[i];
    if (e.target.dataset.tag) {
      d.tag = e.target.dataset.tag;
      $$('.tag-pick button', card).forEach(function (b) {
        b.classList.toggle('on', b.dataset.tag === d.tag);
      });
      return;
    }
    var act = e.target.dataset.act;
    if (act === 'drop') {
      state.drafts.splice(i, 1);
      renderDrafts();
    } else if (act === 'save') {
      saveDraft(i);
    }
  });

  function saveDraft(i, quiet) {
    var d = state.drafts[i];
    if (!d) return false;
    var date = normDate(d.date) || todayYmd();
    var start = d.start ? normTime(d.start) : '';
    var end = d.end ? normTime(d.end) : '';
    if (start && !end) end = addMinutes(start, state.settings.duration);
    if (start && end && VP.toMins(end) <= VP.toMins(start)) end = addMinutes(start, state.settings.duration);
    var ev = {
      id: genId(),
      title: (d.title || '').trim() || '일정',
      date: date,
      start: start || '',
      end: end || '',
      place: (d.place || '').trim(),
      tag: VP.TAGS.indexOf(d.tag) >= 0 ? d.tag : '기타',
      remind: +d.remind || 0,
      memo: (d.memo || '').trim(),
      done: false,
      created: Date.now()
    };
    state.events.push(ev);
    persist();
    state.drafts.splice(i, 1);
    state.selected = ev.date;
    state.cursor = parseYmd(ev.date);
    renderAll();
    if (!quiet) toast('저장했습니다 · 달력에 표시됩니다');
    return true;
  }

  saveAllBtn.addEventListener('click', function () {
    var n = state.drafts.length;
    if (!n) return;
    var first = state.drafts[0];
    for (var i = state.drafts.length - 1; i >= 0; i--) saveDraft(i, true);
    state.selected = first.date;
    state.cursor = parseYmd(first.date);
    renderAll();
    toast(n + '건을 저장했습니다 · 달력에 표시됩니다');
  });

  $('#btnAddManual').addEventListener('click', function () {
    state.drafts.unshift({
      title: '', date: state.selected || todayYmd(), start: '', end: '',
      place: '', tag: '업무', remind: state.settings.remind, memo: ''
    });
    renderDrafts();
    var first = draftList.querySelector('.draft input[data-f="title"]');
    if (first) first.focus();
    if (window.innerWidth < 1024) {
      $('#review').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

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
      var evs = list.slice(0, 2).map(function (e) {
        return '<span class="cal-ev">' + (e.start ? esc(e.start) + ' ' : '') + esc(e.title) + '</span>';
      }).join('');
      var dots = '<span class="cal-dots">' + list.slice(0, 4).map(function () { return '<i></i>'; }).join('') + '</span>';
      return '<button type="button" class="' + cls + '" data-date="' + c.date + '" role="gridcell" aria-label="' + esc(label) + '">' +
        '<span class="cal-d">' + c.d + '</span>' + evs + dots + '</button>';
    }).join('');
  }

  calGrid.addEventListener('click', function (e) {
    var cell = e.target.closest('.cal-cell[data-date]');
    if (!cell) return;
    state.selected = cell.dataset.date;
    if (state.view !== 'month') setView('month');
    renderCalendar();
    renderList();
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

  function setView(v) {
    state.view = v;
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
    b.addEventListener('click', function () { setView(b.dataset.view); });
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
    if (state.view === 'list') {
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
    if (e.place) sub.push('<span class="ev-place">' + esc(e.place) + '</span>');
    if (e.tag) sub.push('<span class="tag-dot">' + esc(e.tag) + '</span>');
    if (+e.remind) sub.push('<span class="ev-alarm">알림 ' + (X.REMIND_LABEL[e.remind] || e.remind + '분 전') + '</span>');
    if (e.memo) sub.push('<span class="ev-memo">' + esc(e.memo) + '</span>');
    return '<div class="ev' + (e.done ? ' is-done' : '') + '" data-id="' + esc(e.id) + '">' +
      '<button type="button" class="ev-done" data-act="done" aria-pressed="' + (e.done ? 'true' : 'false') + '" aria-label="완료 표시">✓</button>' +
      '<div class="ev-main">' +
        '<div class="ev-top"><span class="ev-time">' + esc(time) + '</span><span class="ev-title">' + esc(e.title) + '</span></div>' +
        '<div class="ev-sub">' + sub.join('') + '</div>' +
      '</div>' +
      '<div class="ev-acts">' +
        '<button type="button" data-act="ics" title="이 일정만 .ics로 내려받기">.ics</button>' +
        '<button type="button" data-act="gcal" title="구글 캘린더에서 열기">구글</button>' +
        '<button type="button" data-act="edit" title="수정">수정</button>' +
        '<button type="button" data-act="del" class="a-del" title="삭제">삭제</button>' +
      '</div>' +
    '</div>';
  }

  function renderList() {
    var list = visibleEvents();
    var t = todayYmd();
    if (state.view === 'month') {
      listTitle.textContent = state.selected === t ? '오늘 · ' + X.dateLabel(state.selected) : X.dateLabel(state.selected);
    } else {
      listTitle.textContent = state.filter === 'done' ? '완료한 일정' : state.filter === 'upcoming' ? '예정된 일정' : '전체 일정';
    }
    listCount.textContent = list.length + '건';
    eventList.innerHTML = list.map(function (e) { return rowHtml(e, state.view === 'list'); }).join('');
    eventEmpty.hidden = list.length > 0;
    if (!list.length) {
      eventEmpty.querySelector('.empty-ttl').textContent = state.view === 'list'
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
      download(X.icsName([ev]), X.buildICS([ev]), 'text/calendar');
      toast('이 일정을 .ics로 내려받았습니다');
    } else if (act === 'gcal') {
      window.open(X.gcalUrl(ev), '_blank', 'noopener');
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
    $('#eStart').dataset.last = ev.start;
    $('#eEnd').dataset.last = ev.end;
    openModal('#mEdit');
  }
  (function editStartSync() {
    var st = $('#eStart'), en = $('#eEnd');
    if (!st || !en) return;
    var orig = { s: '', e: '' };
    $('#mEdit').addEventListener('transitionend', function () {});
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
    ev.date = normDate($('#eDate').value) || ev.date;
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

  /* ── 내보내기 ─────────────────────────────────────────── */
  function ensureEvents() {
    if (!state.events.length) {
      toast('저장된 일정이 없습니다. 먼저 카드를 저장해 주세요');
      return false;
    }
    return true;
  }
  $('#btnIcsAll').addEventListener('click', function () {
    if (!ensureEvents()) return;
    var list = sortEvents(state.events);
    download(X.icsName(list), X.buildICS(list), 'text/calendar');
    toast('일정 ' + list.length + '건을 .ics로 내려받았습니다');
  });
  $('#btnCsv').addEventListener('click', function () {
    if (!ensureEvents()) return;
    var list = sortEvents(state.events);
    download(X.csvName(list), X.buildCSV(list), 'text/csv');
    toast('CSV를 내려받았습니다 · 엑셀에서 바로 열립니다');
  });
  $('#btnCopyBrief').addEventListener('click', function () {
    var list = visibleEvents();
    if (!list.length) { toast('복사할 일정이 없습니다'); return; }
    copyText(X.buildBriefing(list), list.length + '건 브리핑을 복사했습니다 · 단톡방에 붙여넣으세요');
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
    download(X.icsName(list), X.buildICS(list), 'text/calendar');
    closeModal('#mSelect');
    toast('선택한 ' + list.length + '건을 .ics로 내려받았습니다');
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
    btnAi.disabled = !on;
    btnAi.title = on ? 'OpenAI로 정리' : '설정에서 OpenAI 키를 넣으면 켜집니다';
    $('#aiNote').textContent = on
      ? 'AI 정리가 켜져 있습니다. 긴 회의록은 ‘AI 정리’로, 짧은 문장은 ‘일정 정리하기’로 정리하세요.'
      : '설정에서 OpenAI 키를 넣으면 긴 회의록을 AI로 정리합니다. 키가 없으면 내장 엔진이 서버 없이 동작합니다.';
  }
  $('#btnSettings').addEventListener('click', function () {
    syncSettingsUi();
    openModal('#mSettings');
  });
  $('#btnHelp').addEventListener('click', function () { openModal('#mHelp'); });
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
    if (!key) { toast('설정에서 OpenAI API 키를 먼저 넣어 주세요'); openModal('#mSettings'); return; }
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
      renderDrafts();
      toast('AI로 ' + list.length + '건을 정리했습니다 · 확인하고 저장하세요');
      if (window.innerWidth < 1024) $('#review').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      runParse(true);
      toast('AI 정리에 실패했습니다(' + (err.message || '오류') + ') · 내장 엔진으로 정리했습니다');
    } finally {
      btnAi.textContent = old;
      btnAi.disabled = !state.settings.key;
    }
  }
  btnAi.addEventListener('click', aiParse);

  /* ── 렌더 ─────────────────────────────────────────────── */
  function renderMeta() {
    var t = todayYmd();
    var d = new Date();
    $('#todayNum').textContent = d.getDate();
    $('#todaySub').textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 · ' + WEEK[d.getDay()] + '요일';
    var n = state.events.filter(function (e) { return e.date === t && !e.done; }).length;
    $('#todayLine').textContent = '오늘 일정 ' + n + '건';
    $('#headCount').textContent = '저장 ' + state.events.length + '건';
  }
  function renderAll() {
    renderDrafts();
    renderCalendar();
    renderList();
    renderMeta();
    syncSettingsUi();
  }
  function persist() { write(LS_EV, state.events); }

  // 시작
  if (state.events.length) {
    state.selected = todayYmd();
    state.cursor = parseYmd(todayYmd());
  }
  setView('month');
  renderAll();

  // 테스트·디버그용 (비밀값 없음)
  window.VPApp = {
    state: state,
    parse: VP.parse,
    renderAll: renderAll,
    events: function () { return state.events.slice(); },
    drafts: function () { return state.drafts.slice(); }
  };
})();
