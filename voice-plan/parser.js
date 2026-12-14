/*! 보이스플랜 parser.js — 한국어 자연어 일정 파서 (외부 라이브러리·서버 없음)
 *  한 문장에 섞인 여러 일정을 나누고, 상대 날짜(오늘/내일/모레/이번주·다음주 요일)를
 *  실제 날짜로 계산해 제목·날짜·시작·종료·장소·태그·알림·메모를 뽑아낸다.
 *  브라우저에서는 window.VP, Node에서는 module.exports 로 쓴다(테스트용).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VP = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var DAYNO = { '일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6 };
  var TAGS = ['미팅', '현장', '발주', '업무', '개인', '기타'];
  var REMINDS = [0, 10, 30, 60];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtTime(mins) {
    if (mins == null || isNaN(mins)) return '';
    mins = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
    return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60);
  }
  function toMins(hhmm) {
    if (!hhmm) return null;
    var p = String(hhmm).split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) {
    var x = startOfDay(d);
    x.setDate(x.getDate() + n);
    return x;
  }
  function weekStartMon(d) {
    var s = startOfDay(d);
    var back = (s.getDay() + 6) % 7; // 월=0 … 일=6
    return addDays(s, -back);
  }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }

  /* ── 문장 나누기 ─────────────────────────────────────────── */

  function protectParens(s) {
    var store = [];
    s = s.replace(/[\(\[]([^\)\]]{0,90})[\)\]]/g, function (m) {
      store.push(m);
      return '§' + (store.length - 1) + '§';
    });
    return { s: s, store: store };
  }
  function restoreParens(s, store) {
    return s.replace(/§(\d+)§/g, function (m, i) { return store[+i] != null ? store[+i] : m; });
  }

  function splitClauses(text) {
    var pp = protectParens(String(text || ''));
    var s = pp.s.replace(/\r/g, '\n');
    // 접속어는 뒤에 날짜·시간 표현이 올 때만 끊는다("생각하고 결정" 같은 말은 그대로).
    var look = '(?=\\s*(?:오늘|금일|내일|명일|모레|글피|이번|다음|담|차\\s*주|월요일|화요일|수요일|목요일|금요일|토요일|일요일|월|화|수|목|금|토|일\\s*요일|오전|오후|아침|점심|저녁|밤|새벽|정오|\\d))';
    s = s.replace(new RegExp('([가-힣0-9])\\s*(?:이랑|랑|하고)\\s*' + look, 'g'), '$1|');
    s = s.split(/\s*(?:,|·|ㆍ|;|\||\n|그리고|그러고|그다음|그\s*담에|담에|또는)\s*/g);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = restoreParens(s[i], pp.store).replace(/\s+/g, ' ').trim();
      c = c.replace(/^(?:그리고|그러고|그다음|자|음+|어+|아)(?=\s|$)\s*/g, '').trim();
      c = c.replace(/^[.\-–—:·]+|[.\-–—:·]+$/g, '').trim();
      if (c.length >= 2) out.push(c);
    }
    return out;
  }

  function cutMatch(state, m, dropLeadingSpace) {
    var s = state.s;
    var start = m.index, len = m[0].length;
    if (dropLeadingSpace) {
      var lead = /^\s*/.exec(m[0])[0].length;
      start += lead; len -= lead;
    }
    state.s = s.slice(0, start) + ' ' + s.slice(start + len);
    state.removed.push(String(m[0]).trim());
  }

  /* ── 날짜 ───────────────────────────────────────────────── */

  function dateFromMD(ref, mo, da) {
    var y = ref.getFullYear();
    var cand = new Date(y, mo - 1, da);
    if (isNaN(cand.getTime())) return null;
    var diff = (cand - startOfDay(ref)) / 86400000;
    if (diff < -300) cand = new Date(y + 1, mo - 1, da);
    else if (diff > 300) cand = new Date(y - 1, mo - 1, da);
    return cand;
  }

  function cutDate(state, ref) {
    var s = state.s, m;
    var rels = [['오늘모레', 2], ['내일모레', 2], ['글피', 3], ['모레', 2], ['내일', 1], ['명일', 1], ['오늘', 0], ['금일', 0]];
    for (var i = 0; i < rels.length; i++) {
      m = new RegExp(rels[i][0]).exec(s);
      if (m) {
        cutMatch(state, m);
        return addDays(ref, rels[i][1]);
      }
    }
    m = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*(?:일|날)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return new Date(+m[1], +m[2] - 1, +m[3]);
    }
    m = /(\d{1,2})\s*월\s*(\d{1,2})\s*(?:일|날)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return dateFromMD(ref, +m[1], +m[2]);
    }
    m = /(이번|다음|담)\s*달\s*(\d{1,2})\s*(?:일|날)/.exec(s);
    if (m) {
      var based = new Date(ref.getFullYear(), ref.getMonth() + (m[1] === '이번' ? 0 : 1), +m[2]);
      cutMatch(state, m);
      return based;
    }
    m = /(?:^|[\s,])(\d{1,2})\s*[\/.]\s*(\d{1,2})(?=\s|$)/.exec(s);
    if (m) {
      cutMatch(state, m, true);
      return dateFromMD(ref, +m[1], +m[2]);
    }
    m = /(이번|다음|다다음|담|차)\s*주\s*(?:간\s*)?(월|화|수|목|금|토|일)\s*(?:요일)?/.exec(s);
    if (m) {
      var wk = m[1] === '이번' ? 0 : m[1] === '다다음' ? 14 : 7;
      var target = addDays(weekStartMon(ref), wk + ((DAYNO[m[2]] + 6) % 7));
      cutMatch(state, m);
      return target;
    }
    m = /(?:^|[\s,])(월|화|수|목|금|토|일)\s*요일(?:에|날)?/.exec(s);
    if (m) {
      var t2 = addDays(ref, ((DAYNO[m[1]] - ref.getDay()) + 7) % 7);
      cutMatch(state, m, true);
      return t2;
    }
    m = /주말/.exec(s);
    if (m) {
      cutMatch(state, m);
      return addDays(ref, ((6 - ref.getDay()) + 7) % 7);
    }
    var kor = { '하루': 1, '이틀': 2, '사흘': 3, '나흘': 4, '닷새': 5, '엿새': 6, '이레': 7, '여드레': 8, '아흐레': 9, '열흘': 10 };
    m = /(하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘)\s*(?:뒤|후|이따|뒤에|후에)?/.exec(s);
    if (m) {
      cutMatch(state, m);
      return addDays(ref, kor[m[1]]);
    }
    m = /(\d{1,2})\s*일\s*(?:뒤|후|이따|뒤에|후에)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return addDays(ref, +m[1]);
    }
    m = /(일주일|한\s*주일|이주일|보름)\s*(?:뒤|후)?/.exec(s);
    if (m) {
      var n = /보름/.test(m[1]) ? 15 : /이주일/.test(m[1]) ? 14 : 7;
      cutMatch(state, m);
      return addDays(ref, n);
    }
    m = /(\d{1,2})\s*주\s*(?:뒤|후)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return addDays(ref, +m[1] * 7);
    }
    // "18일"처럼 달을 말하지 않은 날짜 — 이번 달 18일(이미 지난 날이면 다음 달)
    m = /(?:^|[\s,])(\d{1,2})\s*일(?:에|까지|날|부터)?(?=\s|,|$)/.exec(s);
    if (m) {
      var day = +m[1];
      if (day >= 1 && day <= 31) {
        var cand = new Date(ref.getFullYear(), ref.getMonth(), day);
        if (cand.getDate() === day) {
          if ((cand - startOfDay(ref)) / 86400000 < -7) cand = new Date(ref.getFullYear(), ref.getMonth() + 1, day);
          if (cand.getDate() === day) {
            cutMatch(state, m, true);
            return cand;
          }
        }
      }
    }
    return null;
  }

  /* ── 시각 ───────────────────────────────────────────────── */

  function hour24(h, mer) {
    if (mer === '오후' || mer === '저녁' || mer === '밤' || mer === '낮') return h < 12 ? h + 12 : h;
    if (mer === '점심') return h <= 2 ? h + 12 : h;
    if (mer === '정오') return 12;
    if (mer === '자정') return 0;
    if (mer === '오전' || mer === '아침' || mer === '새벽') return h === 12 ? 0 : h;
    // 오전·오후를 말하지 않았을 때: 1~6시는 오후(업무·약속), 7~11시는 오전
    if (h >= 1 && h <= 6) return h + 12;
    return h;
  }

  function timeMatches(s) {
    var list = [], m, re;
    re = /(\d{1,2})\s*:\s*(\d{2})/g;
    while ((m = re.exec(s))) list.push({ start: m.index, end: m.index + m[0].length, h: +m[1], mi: +m[2] });
    re = /(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?/g;
    while ((m = re.exec(s))) {
      var mi = m[2] ? +m[2] : (m[3] ? 30 : 0);
      list.push({ start: m.index, end: m.index + m[0].length, h: +m[1], mi: mi });
    }
    re = /(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열한|열두|열)\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?/g;
    var KORH = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10, '열한': 11, '열두': 12 };
    while ((m = re.exec(s))) {
      var mi2 = m[2] ? +m[2] : (m[3] ? 30 : 0);
      list.push({ start: m.index, end: m.index + m[0].length, h: KORH[m[1]], mi: mi2 });
    }
    list.sort(function (a, b) { return a.start - b.start; });
    return list;
  }

  function merBefore(s, idx) {
    var re = /(새벽|아침|오전|점심|낮|오후|저녁|밤|정오|자정)/g, m, best = null;
    while ((m = re.exec(s))) {
      if (m.index + m[1].length <= idx && idx - (m.index + m[1].length) <= 6) {
        best = { i: m.index, w: m[1] };
      }
    }
    return best;
  }

  function cutTime(state, ref, defaultMinutes) {
    var s = state.s;
    var list = timeMatches(s);
    if (!list.length) return null;
    var dflt = defaultMinutes || 60;
    var used = null;
    if (list.length >= 2) {
      var gap = s.slice(list[0].end, list[1].start);
      if (/[~∼\-–—]|부터|에서/.test(gap)) used = { a: list[0], b: list[1] };
    }
    if (!used) used = { a: list[0], b: null };

    var merA = merBefore(s, used.a.start);
    var ha = hour24(used.a.h, merA ? merA.w : null);
    var startMin = ha * 60 + used.a.mi;
    var endMin;
    var spanStart = merA ? merA.i : used.a.start;
    var spanEnd = used.a.end;

    if (used.b) {
      var gapText = s.slice(used.a.end, used.b.start);
      var merB = /오전|오후|아침|저녁|밤|새벽|점심|정오|자정/.test(gapText) ? merBefore(s, used.b.start) : null;
      var hb = hour24(used.b.h, merB ? merB.w : (merA ? merA.w : null));
      endMin = hb * 60 + used.b.mi;
      if (endMin <= startMin && hb < 12 && startMin >= 11 * 60) endMin += 12 * 60;
      spanEnd = used.b.end;
    } else {
      var dur = /(\d{1,2})\s*시간(?:\s*(반))?/.exec(s);
      var durK = /(한|두|세|네|다섯|여섯)\s*시간(?:\s*(반))?/.exec(s);
      var add = dflt;
      if (dur) { add = (+dur[1]) * 60 + (dur[2] ? 30 : 0); spanEnd = Math.max(spanEnd, dur.index + dur[0].length); }
      else if (durK) {
        var kn = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6 }[durK[1]];
        add = kn * 60 + (durK[2] ? 30 : 0);
        spanEnd = Math.max(spanEnd, durK.index + durK[0].length);
      }
      endMin = startMin + add;
    }
    if (endMin > 23 * 60 + 59) endMin = 23 * 60 + 59;
    if (endMin <= startMin) endMin = startMin + 30;

    state.s = s.slice(0, spanStart) + ' ' + s.slice(spanEnd);
    state.removed.push(s.slice(spanStart, spanEnd));
    return { start: fmtTime(startMin), end: fmtTime(endMin) };
  }

  /* ── 알림 · 메모 ─────────────────────────────────────────── */

  function cutRemind(state) {
    var s = state.s, m;
    if (/(?:알림|알려|알람)\s*(?:은|는|도)?\s*(?:없|안\s*받|빼|하지)/.test(s)) {
      state.s = s.replace(/(?:알림|알려|알람)\s*(?:은|는|도)?\s*(?:없|안\s*받|빼|하지)\S*/g, ' ');
      return { value: 0, explicit: true };
    }
    m = /(\d{1,3})\s*분\s*(?:전|앞|전에|전까지)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return { value: +m[1], explicit: true };
    }
    m = /(한|두|1|2)\s*시간\s*(?:전|앞|전에)/.exec(s);
    if (m) {
      cutMatch(state, m);
      return { value: /^(1|한)$/.test(m[1]) ? 60 : 120, explicit: true };
    }
    return { value: null, explicit: false };
  }

  function cutMemo(state) {
    var s = state.s, m;
    m = /[\(\[]([^\)\]]{2,90})[\)\]]/.exec(s);
    if (m) {
      cutMatch(state, m);
      return m[1].trim();
    }
    m = /(?:메모|참고|준비물|챙길\s*것)\s*[:：]\s*(.{2,90})$/.exec(s);
    if (m) {
      state.s = s.slice(0, m.index) + ' ';
      state.removed.push(m[0]);
      return m[1].trim();
    }
    return '';
  }

  /* ── 장소 · 태그 · 제목 ─────────────────────────────────── */

  var PLACE_SUFFIX = ['물류센터', '주민센터', '사무실', '고객사', '거래처', '스튜디오', '작업장', '공장', '창고', '본사', '매장', '지점', '현장', '센터', '빌딩', '타워', '호텔', '병원', '은행', '카페', '식당', '주차장', '학교', '공항'];
  var NOT_PLACE = /^(회의|미팅|발주|정산|통화|식사|점심|저녁|오전|오후|아침|밤|오늘|내일|모레|이번|다음|자재|업무|보고|연락|작업|마감|알림)$/;

  function findPlace(s) {
    var m;
    m = /(?:^|[\s,])([가-힣A-Za-z0-9]{1,10}(?:\s[가-힣A-Za-z0-9]{1,10}){0,2})\s*에서(?=\s|$)/.exec(s);
    if (m && !NOT_PLACE.test(m[1].trim()) && m[1].trim().length >= 2) {
      var lead = /^\s*/.exec(m[0])[0].length;
      var pl = m[1].trim().replace(/^(?:에|은|는|이|가|도|만|그|저|이번|다음)\s+/, '');
      if (pl.length < 2) return null;
      return { place: pl, start: m.index + lead, end: m.index + m[0].length };
    }
    var re = new RegExp('([가-힣A-Za-z]{2,12})\\s*(' + PLACE_SUFFIX.join('|') + ')');
    m = re.exec(s);
    if (m && !NOT_PLACE.test(m[1])) {
      return { place: (m[1] + ' ' + m[2]).trim(), start: m.index, end: m.index + m[0].length };
    }
    m = /(?:^|[\s])([가-힣]{2,8}(?:역|동|구|읍|면))(?=\s|$|에서|근처|쪽)/.exec(s);
    if (m && !NOT_PLACE.test(m[1])) {
      var st = m.index + (/^\s*/.exec(m[0])[0].length);
      return { place: m[1], start: st, end: st + m[1].length };
    }
    return null;
  }

  var TAG_RULES = [
    ['현장', /현장|공사|시공|실측|점검|하자|안전/],
    ['발주', /발주|주문|매입|입고|납품|배송|자재|재고|출고/],
    ['미팅', /미팅|회의|상담|면담|보고|계약|거래처|고객사|영업|협의/],
    ['업무', /서류|마감|제출|정산|결재|세금|신고|보고서|견적|전화|통화|연락|메일|이메일|작업|확인/],
    ['개인', /식사|점심|저녁|아침|커피|병원|약속|운동|가족|아이|학원|은행|미용|친구|생일|장보기/]
  ];

  function detectTag(text) {
    for (var i = 0; i < TAG_RULES.length; i++) {
      if (TAG_RULES[i][1].test(text)) return TAG_RULES[i][0];
    }
    return null;
  }

  function cleanTitle(s) {
    var t = String(s || '').replace(/\s+/g, ' ');
    t = t.replace(/(?:^|\s)(?:알림|알람|알려줘|알려|메모)(?=\s|$)/g, ' ');
    t = t.replace(/^[\s,.\-–—:;·~]+|[\s,.\-–—:;·~]+$/g, '');
    t = t.replace(/(?:^|\s)(?:에|에서|에게|으로|로|부터|까지|쯤|경|정도)(?=\s|$)/g, ' ');
    t = t.replace(/^(?:이랑|랑|하고|와|과|은|는|이|가|을|를|도|만|및)\s+/g, '');
    t = t.replace(/\s+(?:이랑|랑|하고|와|과|은|는|이|가|을|를|도|만|및)$/g, '');
    t = t.replace(/\s+/g, ' ').trim();
    t = t.replace(/^(?:에|에서)\s*/, '');
    return t;
  }

  /* ── 한 덩어리 해석 ─────────────────────────────────────── */

  function parseOne(chunk, ref, inherited, opts) {
    var state = { s: chunk, removed: [] };
    var memo = cutMemo(state);
    var rem = cutRemind(state);
    var date = cutDate(state, ref);
    var time = cutTime(state, ref, opts.defaultMinutes);
    var placeRes = findPlace(state.s);
    var placeName = '';
    if (placeRes) {
      var without = (state.s.slice(0, placeRes.start) + ' ' + state.s.slice(placeRes.end)).replace(/\s+/g, ' ').trim();
      var cleaned = cleanTitle(without);
      placeName = placeRes.place;
      if (cleaned.length >= 2) state.s = without;
    }
    var title = cleanTitle(state.s);
    var tag = detectTag(title + ' ' + placeName) || detectTag(chunk) || '업무';
    var fallback = !title;
    if (fallback) title = placeName || (tag === '업무' ? '일정' : tag);
    if (title.length < 2 && placeName) title = placeName;

    var d = date || inherited || ref;
    return {
      title: title.slice(0, 80),
      date: fmtDate(d),
      dateSource: date ? 'explicit' : (inherited ? 'inherited' : 'default'),
      start: time ? time.start : '',
      end: time ? time.end : '',
      place: placeName,
      tag: tag,
      remind: rem.value == null ? (opts.defaultRemind || 0) : rem.value,
      memo: memo || '',
      needsTime: !time,
      _fallback: fallback,
      _dateSet: !!date,
      _timeSet: !!time,
      _remindSet: rem.explicit,
      _placeSet: !!placeName
    };
  }

  function parse(text, base, opts) {
    var ref = base ? startOfDay(new Date(base.getTime())) : startOfDay(new Date());
    opts = opts || {};
    var chunks = splitClauses(text);
    var out = [];
    var lastDate = null;
    for (var i = 0; i < chunks.length; i++) {
      var ev = parseOne(chunks[i], ref, lastDate, opts);
      var prev = out.length ? out[out.length - 1] : null;
      if (ev._fallback && prev) {
        if (ev._dateSet && !prev._dateSet) { prev.date = ev.date; prev._dateSet = true; prev.dateSource = 'explicit'; }
        if (ev._timeSet && !prev.start) { prev.start = ev.start; prev.end = ev.end; prev._timeSet = true; }
        if (ev._remindSet) prev.remind = ev.remind;
        if (ev.memo && !prev.memo) prev.memo = ev.memo;
        if (ev._placeSet && !prev.place) prev.place = ev.place;
        continue;
      }
      if (ev._fallback && !prev && !ev._dateSet && !ev._timeSet && !ev._remindSet && !ev.memo && !ev.place) continue;
      if (ev._dateSet) lastDate = new Date(ev.date + 'T00:00:00');
      out.push(ev);
    }
    out.sort(function (a, b) {
      return (a.date + ' ' + (a.start || '99:99')).localeCompare(b.date + ' ' + (b.start || '99:99'));
    });
    return out.map(function (e) {
      return {
        title: e.title, date: e.date, start: e.start, end: e.end,
        place: e.place, tag: e.tag, remind: e.remind, memo: e.memo, needsTime: e.needsTime,
        dateSource: e.dateSource || 'default'
      };
    });
  }

  return {
    parse: parse,
    splitClauses: splitClauses,
    cleanTitle: cleanTitle,
    WEEK: WEEK,
    TAGS: TAGS,
    REMINDS: REMINDS,
    fmtDate: fmtDate,
    fmtTime: fmtTime,
    toMins: toMins,
    pad2: pad2,
    daysInMonth: daysInMonth,
    addDays: addDays
  };
});
